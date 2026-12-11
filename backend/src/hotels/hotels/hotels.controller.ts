import {
  BadRequestException, Body, Controller, Delete, Get, NotFoundException,
  Param, Patch, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsString,
  Matches, Max, Min, MinLength, ValidateNested,
} from 'class-validator';
import { Model, Types } from 'mongoose';
import { Hotel } from './hotel.schema';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { HotelBooking } from '../../hotel-bookings/hotel-booking.schema';
import { ReferenceDataService } from '../../reference-data/reference-data/reference-data.service';
import { isRoomAvailableForStay } from './room-availability';

class HotelInput {
  @IsString() @MinLength(1) name: string;
  @IsString() @MinLength(1) address: string;
  @IsString() @MinLength(1) city: string;
  @IsString() @MinLength(1) country: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) photos?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) amenities?: string[];
  @IsOptional() @IsInt() @Min(1) @Max(5) stars?: number;
}

class RoomInput {
  @IsString() @MinLength(1) roomName: string;
  @IsString() @MinLength(1) type: string;
  @IsInt() @Min(1) beds: number;
  @IsInt() @Min(1) maxOccupancy: number;
  @IsNumber() @Min(0) pricePerNight: number;
}

type Actor = { userId: string; role: Role };

class DateRangeInput {
  @IsDateString() start: string;
  @IsDateString() end: string;
}

class UpdateAvailabilityInput extends DateRangeInput {
  @IsOptional() @IsBoolean() remove?: boolean;
  @IsOptional() @IsDateString() originalStart?: string;
  @IsOptional() @IsDateString() originalEnd?: string;
}

class CancellationTierInput {
  @IsInt() @Min(0) @Max(365) daysBefore: number;
  @IsNumber() @Min(0) @Max(100) refundPercent: number;
}

class HotelPoliciesInput {
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) checkInTime?: string;
  @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) checkOutTime?: string;
  @IsOptional() @IsString() policyNotes?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) acceptedPayments?: string[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CancellationTierInput) cancellationTiers?: CancellationTierInput[];
}

@ApiTags('Hotels & rooms')
@Controller('hotels')
export class HotelsController {
  constructor(
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(HotelBooking.name) private readonly bookings: Model<HotelBooking>,
    @InjectModel('Review') private readonly reviews: Model<any>,
    private readonly referenceData: ReferenceDataService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  create(@Body() input: HotelInput) {
    if ((input.photos ?? []).length > 5) throw new BadRequestException('A hotel can have up to 5 photos');
    this.validateLocation(input.city, input.country);
    return this.hotels.create(input);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.HOTEL_MODERATOR)
  async update(@Param('id') id: string, @Body() input: Partial<HotelInput>, @CurrentUser() actor: Actor) {
    if (input.photos && input.photos.length > 5) throw new BadRequestException('A hotel can have up to 5 photos');
    if (input.city !== undefined || input.country !== undefined) {
      this.validateLocation(input.city, input.country);
    }
    const filter: Record<string, unknown> = { _id: id };
    if (actor.role === Role.HOTEL_MODERATOR) filter.moderatorId = actor.userId;
    const hotel = await this.hotels.findOneAndUpdate(filter, input, { returnDocument: 'after', runValidators: true });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    return hotel;
  }

  @Post(':id/rooms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async addRoom(@Param('id') id: string, @CurrentUser() actor: Actor, @Body() room: RoomInput) {
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    if (hotel.rooms.some((item) => item.roomName.toLowerCase() === room.roomName.trim().toLowerCase())) {
      throw new BadRequestException('Room names must be unique within the hotel');
    }
    hotel.rooms.push(room as never);
    await hotel.save();
    return hotel.rooms.at(-1);
  }

  @Patch(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async updateRoom(
    @Param('id') id: string,
    @Param('roomId') roomId: string,
    @CurrentUser() actor: Actor,
    @Body() changes: Partial<RoomInput> & { active?: boolean },
  ) {
    if (!Types.ObjectId.isValid(roomId)) throw new BadRequestException('Enter a valid room id');
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (!room) throw new NotFoundException('Room not found');
    Object.assign(room, changes);
    await hotel.save();
    return room;
  }

  @Post(':id/rooms/:roomId/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async addAvailability(
    @Param('id') id: string, @Param('roomId') roomId: string,
    @CurrentUser() actor: Actor, @Body() range: DateRangeInput,
  ) {
    const start = new Date(range.start); const end = new Date(range.end);
    if (!Types.ObjectId.isValid(roomId) || end <= start) throw new BadRequestException('Enter a valid availability period');
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (!room) throw new NotFoundException('Room not found');
    const overlaps = room.availableRanges.some((item) => start < item.end && end > item.start);
    if (overlaps) throw new BadRequestException('Availability periods cannot overlap');
    room.availableRanges.push({ start, end } as never);
    await hotel.save();
    return room.availableRanges;
  }

  @Post(':id/rooms/:roomId/block')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async blockRoom(
    @Param('id') id: string, @Param('roomId') roomId: string,
    @CurrentUser() actor: Actor, @Body() range: DateRangeInput,
  ) {
    const start = new Date(range.start); const end = new Date(range.end);
    if (!Types.ObjectId.isValid(roomId) || end <= start) throw new BadRequestException('Enter a valid block period');
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (!room) throw new NotFoundException('Room not found');
    const reserved = await this.bookings.exists({ hotelId: hotel._id, 'rooms.roomId': roomId,
      checkIn: { $lt: end }, checkOut: { $gt: start },
      $or: [{ status: 'Confirmed' }, { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } }],
    });
    if (reserved) throw new BadRequestException('This period overlaps an active reservation');
    room.blockedRanges.push({ start, end } as never);
    await hotel.save();
    return room.blockedRanges;
  }

  @Post(':id/rooms/:roomId/deactivate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async deactivateRoom(@Param('id') id: string, @Param('roomId') roomId: string, @CurrentUser() actor: Actor) {
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (!room) throw new NotFoundException('Room not found');
    const reserved = await this.bookings.exists({ hotelId: hotel._id, 'rooms.roomId': roomId,
      $or: [{ status: 'Confirmed' }, { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } }],
    });
    if (reserved) throw new BadRequestException('This room has an active reservation');
    room.active = false;
    await hotel.save();
    return room;
  }

  @Delete(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async deleteRoom(
    @Param('id') id: string, @Param('roomId') roomId: string,
    @CurrentUser() actor: Actor, @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the room deletion to continue');
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const roomIndex = hotel.rooms.findIndex((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (roomIndex < 0) throw new NotFoundException('Room not found');
    if (await this.bookings.exists({ hotelId: hotel._id, 'rooms.roomId': roomId })) {
      throw new BadRequestException('A room can only be deleted before it has been reserved');
    }
    hotel.rooms.splice(roomIndex, 1);
    await hotel.save();
    return { message: 'Room deleted' };
  }

  @Put(':id/policies')
  @ApiOperation({
    summary: 'Set hotel check-in/out times, payment terms and cancellation tiers (HTL-09, HTL-10)',
    description: 'Only the hotel moderator assigned to this hotel, or an administrator, may update its policies.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        checkInTime: { type: 'string', example: '14:00' },
        checkOutTime: { type: 'string', example: '11:00' },
        policyNotes: { type: 'string', example: 'Photo ID required at check-in.' },
        acceptedPayments: { type: 'array', items: { type: 'string' }, example: ['Visa', 'Mastercard'] },
        cancellationTiers: {
          type: 'array',
          example: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 1, refundPercent: 50 }, { daysBefore: 0, refundPercent: 0 }],
          items: {
            type: 'object',
            properties: { daysBefore: { type: 'integer' }, refundPercent: { type: 'number' } },
            required: ['daysBefore', 'refundPercent'],
          },
        },
      },
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.HOTEL_MODERATOR)
  async updatePolicies(
    @Param('id') id: string,
    @CurrentUser() actor: Actor,
    @Body() input: HotelPoliciesInput,
  ) {
    const filter: Record<string, unknown> = { _id: id };
    if (actor.role === Role.HOTEL_MODERATOR) filter.moderatorId = actor.userId;
    if (input.cancellationTiers) {
      const days = input.cancellationTiers.map((tier) => tier.daysBefore);
      if (new Set(days).size !== days.length) throw new BadRequestException('Each cancellation threshold can only appear once');
      input.cancellationTiers.sort((a, b) => b.daysBefore - a.daysBefore);
    }
    const hotel = await this.hotels.findOneAndUpdate(filter, input, { returnDocument: 'after', runValidators: true });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    return {
      hotelId: String(hotel._id),
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
      policyNotes: hotel.policyNotes,
      acceptedPayments: hotel.acceptedPayments,
      cancellationTiers: hotel.cancellationTiers,
    };
  }

  @Patch(':id/rooms/:roomId/availability')
  @ApiOperation({
    summary: 'Update or remove a room availability range (HTL-05, HTL-06)',
    description: 'Send `start`/`end` to add a range, plus `originalStart`/`originalEnd` to replace an existing range, or `remove: true` to delete it.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        start: { type: 'string', example: '2027-06-01' },
        end: { type: 'string', example: '2027-06-30' },
        originalStart: { type: 'string', example: '2027-06-01' },
        originalEnd: { type: 'string', example: '2027-06-30' },
        remove: { type: 'boolean', example: false },
      },
      required: ['start', 'end'],
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR)
  async updateAvailability(
    @Param('id') id: string,
    @Param('roomId') roomId: string,
    @CurrentUser() actor: Actor,
    @Body() input: UpdateAvailabilityInput,
  ) {
    const start = new Date(input.start); const end = new Date(input.end);
    if (!Types.ObjectId.isValid(roomId) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Enter a valid availability period');
    }
    const hotel = await this.hotels.findOne({ _id: id, moderatorId: actor.userId });
    if (!hotel) throw new NotFoundException('Hotel not found or not assigned to your account');
    const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === roomId);
    if (!room) throw new NotFoundException('Room not found');

    if (input.remove) {
      const before = room.availableRanges.length;
      room.availableRanges = room.availableRanges.filter((range) =>
        !(new Date(range.start).toISOString() === start.toISOString() && new Date(range.end).toISOString() === end.toISOString()));
      if (room.availableRanges.length === before) throw new NotFoundException('Availability range not found');
    } else {
      const originalStart = input.originalStart ? new Date(input.originalStart) : null;
      const originalEnd = input.originalEnd ? new Date(input.originalEnd) : null;
      const target = originalStart && originalEnd
        ? room.availableRanges.find((range) =>
          new Date(range.start).getTime() === originalStart.getTime() && new Date(range.end).getTime() === originalEnd.getTime())
        : room.availableRanges.find((range) => start < range.end && end > range.start);
      if (target) {
        if (room.availableRanges.some((range) => range !== target && start < range.end && end > range.start)) {
          throw new BadRequestException('Availability periods cannot overlap');
        }
        target.start = start; target.end = end;
      } else {
        if (room.availableRanges.some((range) => start < range.end && end > range.start)) {
          throw new BadRequestException('Availability periods cannot overlap');
        }
        room.availableRanges.push({ start, end } as never);
      }
    }
    await hotel.save();
    return room.availableRanges;
  }

  @Get(':id/rooms/available')
  @ApiOperation({
    summary: 'List rooms available for a stay (HTL-15)',
    description: 'Combines the room availability windows, blocked ranges and overlapping reservations for the requested dates.',
  })
  async availableRooms(
    @Param('id') id: string,
    @Query('checkIn') checkIn?: string,
    @Query('checkOut') checkOut?: string,
    @Query('guests') guests = '1',
  ) {
    const hotel = await this.hotels.findById(id).lean();
    if (!hotel || !hotel.active) throw new NotFoundException('Hotel not found');
    const guestCount = Number(guests);
    if (!Number.isInteger(guestCount) || guestCount < 1) throw new BadRequestException('Enter a valid guest count');
    let start: Date | undefined;
    let end: Date | undefined;
    if (checkIn || checkOut) {
      if (!checkIn || !checkOut || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
        throw new BadRequestException('Provide checkIn and checkOut as YYYY-MM-DD');
      }
      start = new Date(`${checkIn}T00:00:00.000Z`);
      end = new Date(`${checkOut}T00:00:00.000Z`);
      if (end <= start) throw new BadRequestException('Check-out must be after check-in');
    }
    const conflicts = start && end
      ? await this.bookings.find({
        hotelId: hotel._id,
        checkIn: { $lt: end }, checkOut: { $gt: start },
        $or: [{ status: 'Confirmed' }, { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } }],
      }).select('rooms.roomId').lean()
      : [];
    const reserved = new Set(conflicts.flatMap((booking) => booking.rooms.map((room) => String(room.roomId))));
    const rooms = hotel.rooms.filter((room) => room.active && room.maxOccupancy >= guestCount).map((room) => {
      const roomId = String((room as typeof room & { _id: Types.ObjectId })._id);
      const availabilityOk = !start || !end || isRoomAvailableForStay(room, start, end);
      const reservationOk = !reserved.has(roomId);
      return {
        ...room,
        roomId,
        available: availabilityOk && reservationOk,
        reasons: [
          ...(!availabilityOk ? ['Not available for the selected dates'] : []),
          ...(!reservationOk ? ['Already reserved for the selected dates'] : []),
        ],
      };
    });
    return { hotelId: String(hotel._id), checkIn: checkIn ?? null, checkOut: checkOut ?? null, guests: guestCount, rooms };
  }

  @Get(':id/availability')
  @ApiOperation({
    summary: 'View a hotel availability calendar (HTL-08)',
    description: 'Shows each room availability window, blocked range and active reservation for the hotel.',
  })
  async availability(@Param('id') id: string, @Query('from') from?: string, @Query('to') to?: string) {
    const hotel = await this.hotels.findById(id).lean();
    if (!hotel) throw new NotFoundException('Hotel not found');
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    if ((from && Number.isNaN(fromDate!.getTime())) || (to && Number.isNaN(toDate!.getTime()))) {
      throw new BadRequestException('Enter valid from and to dates');
    }
    const reservations = await this.bookings.find({
      hotelId: hotel._id,
      ...(fromDate || toDate ? {
        checkIn: { $lt: toDate ?? new Date('2099-01-01') },
        checkOut: { $gt: fromDate ?? new Date('2000-01-01') },
      } : {}),
    }).select('reference rooms.roomId checkIn checkOut status').lean();
    return {
      hotelId: String(hotel._id),
      rooms: hotel.rooms.map((room) => ({
        roomId: String((room as typeof room & { _id: Types.ObjectId })._id),
        roomName: room.roomName,
        active: room.active,
        availableRanges: room.availableRanges,
        blockedRanges: room.blockedRanges,
        reservations: reservations.filter((booking) => booking.rooms.some((item) =>
          String(item.roomId) === String((room as typeof room & { _id: Types.ObjectId })._id))),
      })),
    };
  }

  @Get('search')
  async search(
    @Query('city') city?: string,
    @Query('country') country?: string,
    @Query('guests') guests = '1',
    @Query('rooms') rooms = '1',
    @Query('checkIn') checkIn?: string,
    @Query('checkOut') checkOut?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minRating') minRating?: string,
    @Query('sort') sort?: 'price' | 'rating',
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const pageNo = this.pageNumber(page, 'page');
    const pageSize = this.pageNumber(limit, 'limit', 100);
    const guestCount = Number(guests);
    const roomCount = Number(rooms);
    if (!Number.isInteger(guestCount) || guestCount < 1 || !Number.isInteger(roomCount) || roomCount < 1) {
      throw new BadRequestException('Enter a valid guest and room count');
    }
    if (checkIn || checkOut) {
      const today = new Date(); today.setUTCHours(0, 0, 0, 0);
      if (!checkIn || !checkOut || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) || new Date(`${checkIn}T00:00:00Z`) < today ||
          new Date(`${checkOut}T00:00:00Z`) <= new Date(`${checkIn}T00:00:00Z`)) {
        throw new BadRequestException('Choose a valid check-in and check-out date');
      }
    }
    const lowerPrice = minPrice === undefined ? undefined : Number(minPrice);
    const upperPrice = maxPrice === undefined ? undefined : Number(maxPrice);
    const ratingFloor = minRating === undefined ? undefined : Number(minRating);
    if ((lowerPrice !== undefined && (!Number.isFinite(lowerPrice) || lowerPrice < 0)) ||
        (upperPrice !== undefined && (!Number.isFinite(upperPrice) || upperPrice < 0)) ||
        (lowerPrice !== undefined && upperPrice !== undefined && lowerPrice > upperPrice)) {
      throw new BadRequestException('Enter a valid minimum and maximum price');
    }
    if (ratingFloor !== undefined && (!Number.isFinite(ratingFloor) || ratingFloor < 1 || ratingFloor > 5)) {
      throw new BadRequestException('Minimum rating must be between 1 and 5');
    }

    const filter: Record<string, unknown> = { active: true, 'rooms.active': true };
    if (city) {
      const airport = this.referenceData.findAirport(city);
      const cityPattern = airport
        ? `^(${this.escapeRegex(city)}|${this.escapeRegex(airport.cityId)})$`
        : this.escapeRegex(city);
      filter.city = new RegExp(cityPattern, 'i');
    }
    if (country) filter.country = new RegExp(this.escapeRegex(country), 'i');
    const hotels = await this.hotels.find(filter).lean();
    const blockedRooms = new Set<string>();
    if (checkIn && checkOut && hotels.length) {
      const reservations = await this.bookings.find({
        hotelId: { $in: hotels.map((hotel) => hotel._id) },
        checkIn: { $lt: new Date(`${checkOut}T00:00:00.000Z`) },
        checkOut: { $gt: new Date(`${checkIn}T00:00:00.000Z`) },
        $or: [
          { status: 'Confirmed' },
          { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
        ],
      }).select('hotelId rooms.roomId').lean();
      reservations.forEach((booking) => booking.rooms.forEach((room) => {
        blockedRooms.add(`${booking.hotelId}:${room.roomId}`);
      }));
    }
    const matches = hotels.flatMap((hotel) => {
      const fitting = hotel.rooms.filter((room) => room.active &&
        room.maxOccupancy >= Math.ceil(guestCount / roomCount) &&
        (!checkIn || !blockedRooms.has(`${hotel._id}:${(room as typeof room & { _id: Types.ObjectId })._id}`)) &&
        (!checkIn || !checkOut || isRoomAvailableForStay(
          room,
          new Date(`${checkIn}T00:00:00Z`),
          new Date(`${checkOut}T00:00:00Z`),
        )),
      );
      if (fitting.length < roomCount) return [];
      const cheapestRoomPrice = Math.min(...fitting.map((room) => room.pricePerNight));
      if (lowerPrice !== undefined && cheapestRoomPrice < lowerPrice) return [];
      if (upperPrice !== undefined && cheapestRoomPrice > upperPrice) return [];
      if (ratingFloor !== undefined && (!hotel.ratingCount || hotel.averageRating < ratingFloor)) return [];
      return [{ ...hotel, cheapestRoomPrice, rooms: fitting }];
    });
    if (sort === 'price') matches.sort((a, b) => a.cheapestRoomPrice - b.cheapestRoomPrice);
    if (sort === 'rating') matches.sort((a, b) => b.averageRating - a.averageRating);
    const total = matches.length;
    const items = matches.slice((pageNo - 1) * pageSize, pageNo * pageSize);
    return { items, page: pageNo, pageSize, total, message: total ? undefined : 'No hotels found' };
  }

  @Get(':id/reservations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  async reservations(@Param('id') id: string, @Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = 20;
    const [items, total] = await Promise.all([
      this.bookings.find({ hotelId: id }).populate('userId', 'name email').sort({ createdAt: -1 })
        .skip((pageNo - 1) * pageSize).limit(pageSize).lean(),
      this.bookings.countDocuments({ hotelId: id }),
    ]);
    return { items, page: pageNo, pageSize, total };
  }

  @Get(':id/reviews')
  async hotelReviews(@Param('id') id: string, @Query('page') page = '1') {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid hotel id');
    const pageNo = Math.max(1, Number(page) || 1);
    const [items, total] = await Promise.all([
      this.reviews.find({ hotelId: id, hidden: false }).populate('userId', 'name status').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.reviews.countDocuments({ hotelId: id, hidden: false }),
    ]);
    const decorated = items.map((item) => {
      const person = item.userId as unknown as { name?: string; status?: string } | string | null;
      if (!person || typeof person !== 'object') return item;
      return {
        ...item,
        userId: {
          ...person,
          name: person.status === 'deactivated' ? 'Deleted user' : (person.name ?? 'Traveler'),
        },
      };
    });
    const hotel = await this.hotels.findById(id).select('averageRating ratingCount');
    return { items: decorated, page: pageNo, pageSize: 10, total, averageRating: hotel?.averageRating ?? 0, ratingCount: hotel?.ratingCount ?? 0 };
  }

  @Get(':id')
  getDetails(@Param('id') id: string) { return this.hotels.findOne({ _id: id, active: true }).lean(); }

  private escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  private pageNumber(value: string, label: string, maximum = Number.MAX_SAFE_INTEGER) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
      throw new BadRequestException(`${label} must be a positive integer${maximum === Number.MAX_SAFE_INTEGER ? '' : ` no greater than ${maximum}`}`);
    }
    return parsed;
  }

  private validateLocation(city?: string, country?: string) {
    if (city && !this.referenceData.hasAirportCityId(city)) {
      throw new BadRequestException('Choose a city id from the uploaded airport dataset');
    }
    if (country && !this.referenceData.hasAirportCountryCode(country)) {
      throw new BadRequestException('Choose a country code from the uploaded airport dataset');
    }
  }
}
