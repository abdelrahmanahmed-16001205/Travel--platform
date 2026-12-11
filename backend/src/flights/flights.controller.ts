import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, NotFoundException,
  Optional, Param, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Type } from 'class-transformer';
import {
  IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength, ValidateNested,
} from 'class-validator';
import { Connection, Model, Types } from 'mongoose';
import { Flight } from './flight.schema';
import { FlightScheduleService } from './flight-schedule.service';
import { Airline } from '../airlines/airline.schema';
import { ReferenceDataService } from '../reference-data/reference-data/reference-data.service';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { Notification } from '../notifications/notification.schema';
import { PaymentsService } from '../payments/payments.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { runAtomic } from '../common/transaction';

class CabinInput {
  @IsIn(['Economy', 'Premium Economy', 'Business', 'First']) category: string;
  @IsInt() @Min(1) seats: number;
  @IsNumber() @Min(0.01) price: number;
  @IsInt() @Min(0) freeBags: number;
  @IsNumber() @Min(0) bagWeightKg: number;
}

class CreateFlightInput {
  @IsString() @MinLength(1) flightNumber: string;
  @IsString() departureAirport: string;
  @IsString() arrivalAirport: string;
  @IsDateString() departureAt: string;
  @IsDateString() arrivalAt: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => CabinInput) cabins: CabinInput[];
}

class UpdateFlightInput {
  @IsOptional() @IsDateString() departureAt?: string;
  @IsOptional() @IsDateString() arrivalAt?: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CabinInput) cabins?: CabinInput[];
}

class UpdateCabinInput {
  @IsOptional() @IsInt() @Min(1) seats?: number;
  @IsOptional() @IsNumber() @Min(0.01) price?: number;
  @IsOptional() @IsInt() @Min(0) freeBags?: number;
  @IsOptional() @IsNumber() @Min(0) bagWeightKg?: number;
}

class FlightSearchQuery {
  @IsString() departureAirport: string;
  @IsString() arrivalAirport: string;
  @IsString() date: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(9) passengers = 1;
  @IsOptional() @IsIn(['one-way', 'round-trip']) tripType?: string;
  @IsOptional() @IsString() returnDate?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9) adults?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9) children?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9) infants?: number;
  @IsOptional() @IsIn(['Economy', 'Premium Economy', 'Business', 'First']) cabin?: string;
  @IsOptional() @IsIn(['price', 'duration', 'departure']) sort?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 10;
}

function localTimeToUtc(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new BadRequestException('Flight times must be entered as local date and time');
  const [, year, month, day, hour, minute, second = '0'] = match;
  const localAsUtc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(localAsUtc));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const zoneAsUtc = Date.UTC(+values.year, +values.month - 1, +values.day, +values.hour, +values.minute, +values.second);
  return new Date(localAsUtc - (zoneAsUtc - localAsUtc));
}

function localDayRange(date: string, timeZone: string) {
  const nextDate = new Date(`${date}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return {
    start: localTimeToUtc(`${date}T00:00`, timeZone),
    end: localTimeToUtc(`${nextDate.toISOString().slice(0, 10)}T00:00`, timeZone),
  };
}

@ApiTags('Airlines & flights')
@Controller('flights')
export class FlightsController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    private readonly referenceData: ReferenceDataService,
    private readonly payments: PaymentsService,
    @Optional() private readonly schedule?: FlightScheduleService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List the signed-in moderator's airline flights (FLT-04)" })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async list(@CurrentUser() actor: { userId: string }) {
    const airline = await this.airlines.findOne({ ownerId: actor.userId });
    if (!airline) return [];
    return this.flights.find({ airlineId: airline._id })
      .populate('airlineId', 'name code logoUrl')
      .sort({ departureAt: 1 })
      .lean();
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async create(@CurrentUser() actor: { userId: string }, @Body() input: CreateFlightInput) {
    const airline = await this.airlines.findOne({ ownerId: actor.userId, active: true });
    if (!airline) throw new NotFoundException('No active airline is assigned to your account');
    const origin = this.referenceData.findAirport(input.departureAirport);
    const destination = this.referenceData.findAirport(input.arrivalAirport);
    if (!origin || !destination) throw new BadRequestException('Choose airports from the airport list');
    const departure = localTimeToUtc(input.departureAt, origin.timeZone);
    const arrival = localTimeToUtc(input.arrivalAt, destination.timeZone);
    if (input.departureAirport.toUpperCase() === input.arrivalAirport.toUpperCase()) {
      throw new BadRequestException('Choose two different airports');
    }
    if (departure <= new Date() || arrival <= departure) {
      throw new BadRequestException('Departure must be in the future and arrival must be later');
    }
    const cabinNames = input.cabins.map((cabin) => cabin.category);
    if (new Set(cabinNames).size !== cabinNames.length) throw new BadRequestException('Each cabin category can only appear once');
    return this.flights.create({
      ...input, airlineId: airline._id,
      departureAirport: input.departureAirport.toUpperCase(),
      arrivalAirport: input.arrivalAirport.toUpperCase(),
      departureAt: departure, arrivalAt: arrival,
      cabins: input.cabins.map((cabin) => ({ ...cabin, bookedSeats: 0, heldSeats: 0 })),
    });
  }

  @Post(':id/cabins')
  @ApiOperation({
    summary: 'Add a cabin category to a flight (FLT-04)',
    description: 'The flight must belong to your assigned airline and must not have bookings yet.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: ['Economy', 'Premium Economy', 'Business', 'First'], example: 'Business' },
        seats: { type: 'integer', example: 12 },
        price: { type: 'number', example: 520 },
        freeBags: { type: 'integer', example: 2 },
        bagWeightKg: { type: 'number', example: 32 },
      },
      required: ['category', 'seats', 'price', 'freeBags', 'bagWeightKg'],
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async addCabin(
    @Param('id') id: string,
    @CurrentUser() actor: { userId: string },
    @Body() input: CabinInput,
  ) {
    const flight = await this.ownedScheduledFlight(id, actor.userId);
    if (await this.bookings.exists({ flightId: flight._id })) {
      throw new ConflictException('Cabins cannot be changed after the flight has bookings');
    }
    if (flight.cabins.some((cabin) => cabin.category === input.category)) {
      throw new ConflictException('This cabin category already exists on the flight');
    }
    flight.cabins.push({ ...input, bookedSeats: 0, heldSeats: 0 } as never);
    await flight.save();
    return flight.cabins.at(-1);
  }

  @Patch(':id/cabins/:cabinId')
  @ApiOperation({
    summary: 'Update a cabin category on a flight (FLT-04, FLT-05)',
    description: '`cabinId` accepts either the cabin subdocument id returned by the create endpoint or the cabin category name.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        seats: { type: 'integer', example: 70 },
        price: { type: 'number', example: 215 },
        freeBags: { type: 'integer', example: 2 },
        bagWeightKg: { type: 'number', example: 30 },
      },
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async updateCabin(
    @Param('id') id: string,
    @Param('cabinId') cabinId: string,
    @CurrentUser() actor: { userId: string },
    @Body() changes: UpdateCabinInput,
  ) {
    const flight = await this.ownedScheduledFlight(id, actor.userId);
    const cabin = this.findCabin(flight, cabinId);
    if (!cabin) throw new NotFoundException('Cabin not found on this flight');
    if (changes.seats !== undefined && changes.seats < cabin.bookedSeats + cabin.heldSeats) {
      throw new BadRequestException('Seat count cannot be below booked and held seats');
    }
    Object.assign(cabin, changes);
    await flight.save();
    return cabin;
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async update(@Param('id') id: string, @CurrentUser() actor: { userId: string }, @Body() changes: UpdateFlightInput) {
    const flight = await this.flights.findById(id);
    if (!flight || flight.status !== 'Scheduled') throw new NotFoundException('Scheduled flight not found');
    const airline = await this.airlines.findOne({ _id: flight.airlineId, ownerId: actor.userId });
    if (!airline) throw new NotFoundException('Flight not found for your airline');

    const bookingExists = await this.bookings.exists({ flightId: flight._id });
    if (changes.departureAt !== undefined) {
      const airport = this.referenceData.findAirport(flight.departureAirport);
      if (!airport) throw new BadRequestException('Departure airport is not in the uploaded dataset');
      flight.departureAt = localTimeToUtc(changes.departureAt, airport.timeZone);
    }
    if (changes.arrivalAt !== undefined) {
      const airport = this.referenceData.findAirport(flight.arrivalAirport);
      if (!airport) throw new BadRequestException('Arrival airport is not in the uploaded dataset');
      flight.arrivalAt = localTimeToUtc(changes.arrivalAt, airport.timeZone);
    }
    if (flight.departureAt <= new Date() || flight.arrivalAt <= flight.departureAt) {
      throw new BadRequestException('Flight arrival must be after a future departure');
    }
    if (changes.cabins) {
      if (new Set(changes.cabins.map((item) => item.category)).size !== changes.cabins.length) {
        throw new BadRequestException('Each cabin category can only appear once');
      }
      for (const update of changes.cabins) {
        const current = flight.cabins.find((item) => item.category === update.category);
        if (!current) {
          if (bookingExists) throw new ConflictException('Cabins cannot be changed after the flight has bookings');
          flight.cabins.push({ ...update, bookedSeats: 0, heldSeats: 0 } as never);
          continue;
        }
        if (update.seats < current.bookedSeats + current.heldSeats) {
          throw new BadRequestException('Seat count cannot be below booked and held seats');
        }
        current.seats = update.seats;
        current.price = update.price;
        current.freeBags = update.freeBags;
        current.bagWeightKg = update.bagWeightKg;
      }
    }
    await flight.save();
    const passengers = await this.bookings.distinct('userId', { flightId: flight._id, status: 'Confirmed' });
    if (changes.departureAt !== undefined || changes.arrivalAt !== undefined) {
      if (passengers.length) await this.notifications.insertMany(passengers.map((userId) => ({
        userId, type: 'flight_schedule', message: `Flight ${flight.flightNumber} schedule has changed.`,
        data: { flightId: String(flight._id) },
      })));
    }
    return flight;
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async cancel(
    @Param('id') id: string,
    @CurrentUser() actor: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the flight cancellation to continue');
    const flight = await this.flights.findById(id);
    if (!flight || flight.status !== 'Scheduled') throw new NotFoundException('Scheduled flight not found');
    if (!(await this.airlines.exists({ _id: flight.airlineId, ownerId: actor.userId }))) {
      throw new NotFoundException('Flight not found for your airline');
    }
    const bookings = await this.bookings.find({
      $or: [{ flightId: flight._id }, { returnFlightId: flight._id }],
      status: { $in: ['Confirmed', 'Pending Payment'] },
    });
    const recipients = new Set(bookings.map((booking) => String(booking.userId)));
    for (const booking of bookings.filter((item) => item.status === 'Confirmed')) {
      await this.payments.refundBooking('FlightBooking', booking.id, booking.total);
    }

    await runAtomic(this.connection, async (session) => {
      const changed = await this.flights.updateOne({ _id: flight._id, status: 'Scheduled' }, { $set: { status: 'Cancelled' } }, { session });
      if (!changed.modifiedCount) throw new ConflictException('Flight status changed while cancelling');
      for (const booking of bookings) {
        const nextStatus = booking.status === 'Confirmed' ? 'Cancelled' : 'Expired';
        await this.bookings.updateOne(
          { _id: booking._id, status: booking.status },
          { $set: { status: nextStatus } },
          { session },
        );
        const legs = booking.segments?.length
          ? booking.segments
          : [{ flightId: booking.flightId, cabin: booking.cabin, seats: booking.seats }];
        for (const leg of legs) {
          if (String(leg.flightId) === String(flight._id)) continue;
          const field = booking.status === 'Confirmed' ? 'bookedSeats' : 'heldSeats';
          await this.flights.updateOne(
            { _id: leg.flightId },
            { $inc: { [`cabins.$[cabin].${field}`]: -leg.seats } },
            { session, arrayFilters: [{ 'cabin.category': leg.cabin, [`cabin.${field}`]: { $gte: leg.seats } }] },
          );
        }
      }
      await this.flights.updateOne({ _id: flight._id }, { $set: { 'cabins.$[].bookedSeats': 0, 'cabins.$[].heldSeats': 0 } }, { session });
    });
    if (recipients.size) await this.notifications.insertMany([...recipients].map((userId) => ({
      userId, type: 'flight_cancelled', message: `Flight ${flight.flightNumber} was cancelled. A full refund has been requested.`,
      data: { flightId: String(flight._id) },
    })));
    return { message: 'Flight cancelled', status: 'Cancelled' };
  }

  @Get(':id/bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  async airlineBookings(
    @Param('id') id: string,
    @CurrentUser() actor: { userId: string },
    @Query('page') page = '1',
  ) {
    const flight = await this.flights.findById(id).populate('airlineId');
    if (!flight) throw new NotFoundException('Flight not found');
    const airline = await this.airlines.findOne({ _id: flight.airlineId, ownerId: actor.userId });
    if (!airline) throw new NotFoundException('Flight not found for your airline');
    const pageNo = Math.max(1, Number(page) || 1);
    const filter = { flightId: flight._id, status: { $in: ['Confirmed', 'Cancelled'] } };
    const [items, total] = await Promise.all([
      this.bookings.find(filter).populate('userId', 'name email').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.bookings.countDocuments(filter),
    ]);
    return {
      items,
      seatsRemaining: flight.cabins.map((cabin) => ({
        category: cabin.category, remaining: cabin.seats - cabin.bookedSeats - cabin.heldSeats,
      })),
      page: pageNo, pageSize: 10, total,
    };
  }

  @Get(':id/passengers.csv')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.AIRLINE_MODERATOR)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportPassengers(@Param('id') id: string, @CurrentUser() actor: { userId: string }) {
    const flight = await this.flights.findById(id);
    if (!flight || !(await this.airlines.exists({ _id: flight.airlineId, ownerId: actor.userId }))) {
      throw new NotFoundException('Flight not found for your airline');
    }
    const bookings = await this.bookings.find({ flightId: flight._id, status: { $in: ['Confirmed', 'Cancelled'] } })
      .select('reference cabin status passengers').lean();
    const rows = [['reference', 'passenger', 'cabin', 'status']];
    for (const booking of bookings) {
      for (const passenger of booking.passengers) {
        rows.push([booking.reference, passenger.fullName, booking.cabin, booking.status]);
      }
    }
    return rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  }

  @Get('search')
  @ApiOperation({
    summary: 'Search one-way or round-trip flights (FLT-11, FLT-12, FLT-15)',
    description: [
      'Supports airport route, departure date, optional `returnDate` for round trips, passenger counts',
      '(`passengers` or `adults`/`children`/`infants`), cabin class, price range, sorting and pagination.',
      'Times are matched against the departure airport IANA time zone from the reference dataset.',
    ].join(' '),
  })
  async search(@Query() query: FlightSearchQuery) {
    const { departureAirport, arrivalAirport, date } = query;
    if (departureAirport?.toUpperCase() === arrivalAirport?.toUpperCase()) {
      throw new BadRequestException('Choose two different airports');
    }
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestException('Minimum price cannot be greater than maximum price');
    }
    this.assertDate(date, 'departure date');
    const origin = this.referenceData.findAirport(departureAirport);
    const destination = this.referenceData.findAirport(arrivalAirport);
    if (!origin || !destination) throw new BadRequestException('Choose airports from the airport list');

    const counts = this.passengerCounts(query);
    const seatsRequired = counts.adults + counts.children;
    const outbound = await this.searchLeg(departureAirport, arrivalAirport, date, query, seatsRequired, origin.timeZone);

    if (query.tripType !== 'round-trip') {
      return {
        ...outbound,
        tripType: 'one-way',
        passengerCounts: counts,
        message: outbound.total ? undefined : 'No flights found',
      };
    }

    if (!query.returnDate) throw new BadRequestException('Provide returnDate for a round-trip search');
    this.assertDate(query.returnDate, 'return date');
    if (query.returnDate < date) throw new BadRequestException('Return date cannot be before the departure date');
    const inbound = await this.searchLeg(arrivalAirport, departureAirport, query.returnDate, query, seatsRequired, destination.timeZone);
    const items = outbound.items.map((flight) => {
      const returnFlights = inbound.items;
      const lowestOutbound = Math.min(...flight.cabins.map((cabinFare) => cabinFare.price));
      const lowestReturn = returnFlights.length
        ? Math.min(...returnFlights.flatMap((item) => item.cabins.map((cabinFare) => cabinFare.price)))
        : 0;
      return {
        ...flight,
        returnFlights,
        roundTripTotalFrom: Math.round((lowestOutbound + lowestReturn) * 100) / 100,
      };
    });
    return {
      items,
      page: query.page,
      pageSize: query.limit,
      total: outbound.total,
      returnDate: query.returnDate,
      tripType: 'round-trip',
      passengerCounts: counts,
      message: outbound.total ? undefined : 'No flights found',
    };
  }

  @Get('calendar')
  @ApiOperation({
    summary: 'Preview lowest fares and flight counts across a multi-day date window',
    description: 'Returns daily flight counts and lowest economy/cabin prices for a route over up to 14 days.',
  })
  async calendar(
    @Query('departureAirport') departureAirport?: string,
    @Query('arrivalAirport') arrivalAirport?: string,
    @Query('startDate') startDate?: string,
    @Query('days') daysParam = '7',
    @Query('cabin') cabin?: string,
  ) {
    if (!departureAirport || !arrivalAirport || !startDate) {
      throw new BadRequestException('Provide departureAirport, arrivalAirport and startDate');
    }
    if (departureAirport.toUpperCase() === arrivalAirport.toUpperCase()) {
      throw new BadRequestException('Choose two different airports');
    }
    this.assertDate(startDate, 'start date');
    const origin = this.referenceData.findAirport(departureAirport);
    const destination = this.referenceData.findAirport(arrivalAirport);
    if (!origin || !destination) throw new BadRequestException('Choose airports from the airport list');

    const totalDays = Math.min(14, Math.max(1, Number(daysParam) || 7));
    const dates = Array.from({ length: totalDays }, (_, index) => {
      const d = new Date(`${startDate}T00:00:00.000Z`);
      d.setUTCDate(d.getUTCDate() + index);
      return d.toISOString().slice(0, 10);
    });

    await Promise.all(
      dates.map((day) => this.schedule?.ensureRouteDateFlights(origin.code, destination.code, day, origin.timeZone)),
    );

    const dayRanges = dates.map((day) => ({ day, ...localDayRange(day, origin.timeZone) }));
    const windowStart = dayRanges[0].start;
    const windowEnd = dayRanges[dayRanges.length - 1].end;

    const flights = await this.flights.find({
      departureAirport: origin.code,
      arrivalAirport: destination.code,
      departureAt: { $gte: windowStart, $lt: windowEnd },
      status: 'Scheduled',
    }).populate({ path: 'airlineId', match: { active: true }, select: 'name code' }).lean();

    const activeFlights = flights.filter((f) => Boolean(f.airlineId));

    return {
      departureAirport: origin.code,
      arrivalAirport: destination.code,
      days: dayRanges.map(({ day, start, end }) => {
        const dayFlights = activeFlights.filter((f) => f.departureAt >= start && f.departureAt < end);
        const fares = dayFlights.flatMap((f) =>
          f.cabins
            .filter((c) => (!cabin || c.category === cabin) && c.seats - c.bookedSeats - c.heldSeats > 0)
            .map((c) => c.price),
        );
        return {
          date: day,
          flightCount: dayFlights.length,
          lowestPrice: fares.length ? Math.min(...fares) : null,
        };
      }),
    };
  }

  @Get(':id/seat-map')
  @ApiOperation({
    summary: 'Preview the live aircraft seat map across all cabins of a flight',
  })
  async seatMap(@Param('id') id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid flight id');
    const flight = await this.flights.findById(id).lean();
    if (!flight) throw new NotFoundException('Flight not found');

    const activeBookings = await this.bookings.find({
      flightId: flight._id,
      seatNumbers: { $exists: true, $ne: [] },
      $or: [
        { status: 'Confirmed' },
        { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
      ],
    }).select('cabin seatNumbers').lean();

    const takenByCabin = new Map<string, Set<string>>();
    for (const booking of activeBookings) {
      const set = takenByCabin.get(booking.cabin) ?? new Set<string>();
      for (const seat of booking.seatNumbers ?? []) set.add(seat);
      takenByCabin.set(booking.cabin, set);
    }

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const cabins = flight.cabins.map((cabin) => {
      const allSeats = Array.from(
        { length: cabin.seats },
        (_, index) => `${Math.floor(index / 6) + 1}${letters[index % 6]}`,
      );
      const takenSet = takenByCabin.get(cabin.category) ?? new Set<string>();
      const taken = allSeats.filter((s) => takenSet.has(s));
      const available = allSeats.filter((s) => !takenSet.has(s));
      return {
        category: cabin.category,
        price: cabin.price,
        seats: cabin.seats,
        seatsRemaining: Math.max(0, cabin.seats - cabin.bookedSeats - cabin.heldSeats),
        freeBags: cabin.freeBags,
        bagWeightKg: cabin.bagWeightKg,
        allSeats,
        taken,
        available,
      };
    });

    return {
      flightId: String(flight._id),
      flightNumber: flight.flightNumber,
      departureAirport: flight.departureAirport,
      arrivalAirport: flight.arrivalAirport,
      cabins,
    };
  }

  @Get(':id')
  async details(@Param('id') id: string) {
    const flight = await this.flights.findById(id).populate('airlineId', 'name code logoUrl').lean();
    if (!flight) throw new NotFoundException('Flight not found');
    const origin = this.referenceData.findAirport(flight.departureAirport);
    const destination = this.referenceData.findAirport(flight.arrivalAirport);
    return {
      ...flight,
      departureLocalTime: origin ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: origin.timeZone }).format(flight.departureAt) : flight.departureAt,
      arrivalLocalTime: destination ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: destination.timeZone }).format(flight.arrivalAt) : flight.arrivalAt,
      cabins: flight.cabins.map((cabin) => ({ ...cabin, seatsRemaining: cabin.seats - cabin.bookedSeats - cabin.heldSeats })),
    };
  }

  private assertDate(value: string, label: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
      throw new BadRequestException(`Enter a valid ${label}`);
    }
  }

  private passengerCounts(query: FlightSearchQuery) {
    const provided = query.adults !== undefined || query.children !== undefined || query.infants !== undefined;
    if (!provided) return { adults: query.passengers, children: 0, infants: 0, seats: query.passengers };
    const adults = query.adults ?? 1;
    const children = query.children ?? 0;
    const infants = query.infants ?? 0;
    if (!adults) throw new BadRequestException('At least one adult is required');
    if (infants > adults) throw new BadRequestException('Each infant must travel with an adult');
    if (adults + children + infants > 9) throw new BadRequestException('A booking can include at most 9 passengers');
    return { adults, children, infants, seats: adults + children };
  }

  private async searchLeg(
    from: string,
    to: string,
    date: string,
    query: FlightSearchQuery,
    seatsRequired: number,
    timeZone: string,
  ) {
    await this.schedule?.ensureRouteDateFlights(from, to, date, timeZone);
    const { start, end } = localDayRange(date, timeZone);
    const flights = await this.flights.find({
      departureAirport: from.toUpperCase(),
      arrivalAirport: to.toUpperCase(),
      departureAt: { $gte: start, $lt: end },
      status: 'Scheduled',
      cabins: { $elemMatch: query.cabin ? { category: query.cabin } : {} },
    }).populate({ path: 'airlineId', match: { active: true }, select: 'name code logoUrl' }).lean();

    const available = flights.map((flight) => ({
      flight,
      fares: flight.cabins.filter((fare) => (!query.cabin || fare.category === query.cabin) &&
        fare.seats - fare.bookedSeats - fare.heldSeats >= seatsRequired &&
        (query.minPrice === undefined || fare.price >= query.minPrice) &&
        (query.maxPrice === undefined || fare.price <= query.maxPrice)),
    })).filter((result) => result.flight.airlineId && result.fares.length > 0);
    if (query.sort === 'price') {
      available.sort((a, b) => Math.min(...a.fares.map((fare) => fare.price)) - Math.min(...b.fares.map((fare) => fare.price)));
    } else if (query.sort === 'duration') {
      available.sort((a, b) => this.duration(a.flight) - this.duration(b.flight));
    } else {
      available.sort((a, b) => new Date(a.flight.departureAt).getTime() - new Date(b.flight.departureAt).getTime());
    }
    return {
      items: available.slice((query.page - 1) * query.limit, query.page * query.limit)
        .map(({ flight, fares }) => ({ ...flight, cabins: fares })),
      page: query.page,
      pageSize: query.limit,
      total: available.length,
    };
  }

  private async ownedScheduledFlight(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid flight id');
    const flight = await this.flights.findOne({ _id: id, status: 'Scheduled' });
    if (!flight) throw new NotFoundException('Scheduled flight not found');
    if (!(await this.airlines.exists({ _id: flight.airlineId, ownerId: userId }))) {
      throw new NotFoundException('Flight not found for your airline');
    }
    return flight;
  }

  private findCabin(flight: Flight, cabinId: string) {
    return flight.cabins.find((cabin) =>
      String((cabin as typeof cabin & { _id?: Types.ObjectId })._id) === cabinId || cabin.category === cabinId);
  }

  private duration(flight: Flight) { return new Date(flight.arrivalAt).getTime() - new Date(flight.departureAt).getTime(); }
}
