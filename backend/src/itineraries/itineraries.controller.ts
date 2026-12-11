import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException,
  Param, Patch, Post, Query, Res, StreamableFile, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags,
} from '@nestjs/swagger';
import {
  ArrayMinSize, IsArray, IsDateString, IsIn, IsMongoId, IsString, MaxLength, MinLength,
} from 'class-validator';
import type { Response } from 'express';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { Flight } from '../flights/flight.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { Itinerary } from './itinerary.schema';
import { buildItineraryPdf } from './itinerary-pdf';
import { ReferenceDataService } from '../reference-data/reference-data/reference-data.service';
import { platformCurrencyCode } from '../common/currency';

class ItineraryInput {
  @IsString() @MinLength(1) @MaxLength(100) title: string;
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) countries: string[];
  @IsDateString() startDate: string;
}

class AttachBookingInput {
  @IsIn(['flight', 'hotel']) type: 'flight' | 'hotel';
  @IsMongoId() bookingId: string;
}

@ApiTags('Itineraries')
@Controller('itineraries')
export class ItinerariesController {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    private readonly referenceData: ReferenceDataService,
    private readonly exchangeRates: ExchangeRatesService,
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List itineraries (ITN-02, ITN-06)',
    description: 'Returns public itineraries plus your own private drafts when signed in. Use `search`, `country`, `page` and `limit` to filter.',
  })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  @ApiQuery({ name: 'country', required: false, example: 'EG' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  async list(
    @Query('search') search = '',
    @Query('country') country?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @CurrentUser() user?: { userId: string; role?: string },
  ) {
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const visibility: Record<string, unknown>[] = user?.role === 'admin'
      ? [{}]
      : [{ visibility: 'Public', hidden: false }];
    if (user?.userId && user.role !== 'admin') visibility.push({ ownerId: new Types.ObjectId(user.userId) });
    const filter: Record<string, unknown> = { $or: visibility };
    if (country) filter.countries = country;
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$and = [{ $or: [
        { title: { $regex: escaped, $options: 'i' } },
        { countries: { $regex: escaped, $options: 'i' } },
        { 'days.city': { $regex: escaped, $options: 'i' } },
      ] }];
    }
    const [items, total] = await Promise.all([
      this.itineraries.find(filter).populate('ownerId', 'name').sort({ updatedAt: -1 })
        .skip((pageNo - 1) * pageSize).limit(pageSize).lean(),
      this.itineraries.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize, total, message: total ? undefined : 'No itineraries found' };
  }

  @Get('public')
  @ApiOperation({
    summary: 'Search public itineraries (ITN-06, ITN-21)',
    description: 'Anonymous search over public itineraries. Filter by free text, country, city, duration (minDays/maxDays) and page.',
  })
  @ApiQuery({ name: 'search', required: false, example: 'Cairo' })
  @ApiQuery({ name: 'country', required: false, example: 'EG' })
  @ApiQuery({ name: 'city', required: false, example: 'cairo' })
  @ApiQuery({ name: 'minDays', required: false, example: 2 })
  @ApiQuery({ name: 'maxDays', required: false, example: 7 })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  async searchPublic(
    @Query('search') search = '',
    @Query('country') country?: string,
    @Query('page') page = '1',
    @Query('city') city?: string,
    @Query('minDays') minDays?: string,
    @Query('maxDays') maxDays?: string,
  ) {
    const pageNo = Math.max(1, Number(page) || 1);
    const conditions: Record<string, unknown>[] = [{ visibility: 'Public', hidden: false }];
    if (country) conditions.push({ countries: country });
    if (city?.trim()) {
      const escapedCity = city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      conditions.push({ 'days.city': { $regex: escapedCity, $options: 'i' } });
    }
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      conditions.push({
        $or: [
          { title: { $regex: escaped, $options: 'i' } },
          { countries: { $regex: escaped, $options: 'i' } },
          { 'days.city': { $regex: escaped, $options: 'i' } },
        ],
      });
    }
    const min = minDays !== undefined && minDays !== '' ? Number(minDays) : NaN;
    const max = maxDays !== undefined && maxDays !== '' ? Number(maxDays) : NaN;
    if (Number.isFinite(min) && min >= 0) conditions.push({ $expr: { $gte: [{ $size: '$days' }, Math.floor(min)] } });
    if (Number.isFinite(max) && max >= 0) conditions.push({ $expr: { $lte: [{ $size: '$days' }, Math.floor(max)] } });
    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
    const [items, total] = await Promise.all([
      this.itineraries.find(filter).populate('ownerId', 'name').sort({ updatedAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.itineraries.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }

  @Get('public/search')
  @ApiOperation({ summary: 'Search public itineraries (alias)' })
  async searchPublicAlias(
    @Query('search') search = '',
    @Query('country') country?: string,
    @Query('page') page = '1',
    @Query('city') city?: string,
    @Query('minDays') minDays?: string,
    @Query('maxDays') maxDays?: string,
  ) {
    return this.searchPublic(search, country, page, city, minDays, maxDays);
  }

  @Get('public/:id')
  @UseGuards(OptionalJwtAuthGuard)
  async publicOne(@Param('id') id: string, @CurrentUser() user?: { userId: string }, @Query('currency') currency?: string) {
    return this.getOne(id, user, currency);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List your itineraries (ITN-05)' })
  mine(@CurrentUser() user: { userId: string }) {
    return this.itineraries.find({ ownerId: user.userId }).sort({ updatedAt: -1 }).lean();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: { userId: string }, @Body() input: ItineraryInput) {
    this.validateCountries(input.countries);
    return this.itineraries.create({ ...input, ownerId: new Types.ObjectId(user.userId) });
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Get one itinerary (ITN-04, ITN-13)',
    description: 'Public itineraries are readable anonymously; private ones are visible only to the owner. Pass `currency` to add an FX-converted budget summary.',
  })
  @ApiQuery({ name: 'currency', required: false, example: 'USD', description: 'Target ISO currency for the converted budget summary' })
  async getOne(
    @Param('id') id: string,
    @CurrentUser() user?: { userId: string; role?: string },
    @Query('currency') currency?: string,
  ) {
    const itinerary = await this.itineraries.findOne({ _id: id }).populate('ownerId', 'name').lean();
    const isOwner = Boolean(itinerary && user?.userId && String(itinerary.ownerId?._id ?? itinerary.ownerId) === user.userId);
    const isAdmin = user?.role === 'admin';
    if (!itinerary || (itinerary.hidden && !isOwner && !isAdmin) || (!itinerary.hidden && itinerary.visibility !== 'Public' && !isOwner && !isAdmin)) {
      throw new NotFoundException('Itinerary not found');
    }
    const days = itinerary.days.map((day, index) => {
      const date = new Date(itinerary.startDate);
      date.setUTCDate(date.getUTCDate() + index);
      return { ...day, date: date.toISOString().slice(0, 10) };
    });
    return {
      ...itinerary,
      days,
      budgetSummary: this.budgetSummary(days),
      ...(currency ? { convertedBudget: await this.convertedBudget(days, currency, itinerary.linkedBookings) } : {}),
      cityGroups: this.cityGroups(days),
    };
  }

  @Get(':id/budget')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Get the itinerary budget converted to one currency (ITN-13)',
    description: 'Uses FXRatesAPI through the NestJS backend to convert every budget, activity and transport amount into the requested currency, then aggregates the result by category and day.',
  })
  @ApiQuery({ name: 'currency', required: false, example: 'USD' })
  async budget(
    @Param('id') id: string,
    @CurrentUser() user?: { userId: string },
    @Query('currency') currency = 'USD',
  ) {
    const itinerary = await this.visibleItinerary(id, user);
    const days = this.daysWithDates(itinerary);
    return {
      itineraryId: String((itinerary as unknown as { _id: unknown })._id),
      requestedCurrency: this.exchangeRates.validateCode(currency, 'Target currency'),
      byCurrency: this.budgetSummary(days),
      ...(await this.convertedBudget(days, currency, itinerary.linkedBookings)),
    };
  }

  @Get(':id/budget-summary')
  @UseGuards(OptionalJwtAuthGuard)
  async budgetSummaryAlias(@Param('id') id: string, @CurrentUser() user?: { userId: string }, @Query('currency') currency = 'USD') {
    return this.budget(id, user, currency);
  }

  @Post(':id/days/:dayNumber/budgets')
  @UseGuards(JwtAuthGuard)
  async addBudgetAlias(@Param('id') id: string, @Param('dayNumber') dayNumber: string, @CurrentUser() user: { userId: string }, @Body() entry: { category: string; amount: number; currency: string }) {
    return this.addBudget(id, dayNumber, user, entry);
  }

  @Post(':id/transport-costs')
  @UseGuards(JwtAuthGuard)
  async addTransportCostAlias(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() entry: { day?: number; dayNumber?: number; mode: string; fromCity: string; toCity: string; amount: number; currency: string },
  ) {
    const dayNumber = entry.day ?? entry.dayNumber ?? 1;
    return this.addTransport(id, String(dayNumber), user, entry);
  }

  @Patch(':id/days/reorder')
  @UseGuards(JwtAuthGuard)
  async reorderDays(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() input: { dayNumber?: number; position?: number; order?: number[] },
  ) {
    const itinerary = await this.ownedItinerary(id, user.userId);
    if (Array.isArray(input.order)) {
      const reordered = input.order.map((n) => itinerary.days[Number(n) - 1]).filter(Boolean);
      if (reordered.length !== itinerary.days.length) throw new BadRequestException('Provide a complete day order');
      itinerary.days = reordered as never;
    } else {
      const from = Number(input.dayNumber) - 1;
      const to = Number(input.position) - 1;
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= itinerary.days.length || to >= itinerary.days.length) {
        throw new BadRequestException('Choose a valid day position');
      }
      const [day] = itinerary.days.splice(from, 1);
      itinerary.days.splice(to, 0, day);
    }
    itinerary.days.forEach((item, index) => { item.number = index + 1; });
    await itinerary.save();
    return itinerary;
  }

  @Get(':id/hotels')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List hotels for an itinerary (ITN-18, ITN-19)',
    description: 'Returns the hotel reservations already linked to the itinerary plus stays in its destination countries/cities that are currently accepting bookings.',
  })
  async itineraryHotels(@Param('id') id: string, @CurrentUser() user?: { userId: string }) {
    const itinerary = await this.visibleItinerary(id, user);
    const linked = (itinerary.linkedBookings ?? []).filter((link) => link.type === 'hotel');
    const [linkedBookings, suggestions] = await Promise.all([
      Promise.all(linked.map(async (link) => ({
        ...link,
        booking: await this.hotelBookings.findById(link.bookingId)
          .populate('hotelId', 'name city country address photos amenities stars averageRating').lean(),
      }))),
      this.hotels.find({
        active: true,
        $or: [
          { country: { $in: itinerary.countries.map((code) => code.toUpperCase()) } },
          { city: { $in: this.cityIdVariants(itinerary.days.map((day) => day.city)) } },
        ],
      }).select('name city country address photos amenities stars averageRating rooms').limit(20).lean(),
    ]);
    return {
      itineraryId: String((itinerary as unknown as { _id: unknown })._id),
      destinations: this.referenceData.destinationLabels([
        ...itinerary.countries,
        ...itinerary.days.map((day) => day.city),
      ]),
      linked: linkedBookings,
      suggestions,
    };
  }

  @Get(':id/flights')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List flights for an itinerary (ITN-17, ITN-19)',
    description: 'Returns linked flight reservations plus scheduled flights between airports in the itinerary destinations.',
  })
  async itineraryFlights(@Param('id') id: string, @CurrentUser() user?: { userId: string }) {
    const itinerary = await this.visibleItinerary(id, user);
    const linked = (itinerary.linkedBookings ?? []).filter((link) => link.type === 'flight');
    const countryAirports = this.referenceData.airportsForCountries(itinerary.countries);
    const cityAirports = this.referenceData.airportsForCities(itinerary.days.map((day) => day.city));
    const destinationAirports = [...new Set([...countryAirports, ...cityAirports])];
    const [linkedBookings, suggestions] = await Promise.all([
      Promise.all(linked.map(async (link) => ({
        ...link,
        booking: await this.flightBookings.findById(link.bookingId)
          .populate('flightId', 'flightNumber departureAirport arrivalAirport departureAt arrivalAt status cabins').lean(),
      }))),
      destinationAirports.length
        ? this.flights.find({
          status: 'Scheduled',
          departureAirport: { $in: destinationAirports },
          arrivalAirport: { $in: destinationAirports },
        }).populate('airlineId', 'name code logoUrl').sort({ departureAt: 1 }).limit(20).lean()
        : Promise.resolve([]),
    ]);
    return {
      itineraryId: String((itinerary as unknown as { _id: unknown })._id),
      destinationAirports,
      linked: linkedBookings,
      suggestions,
    };
  }

  @Post(':id/bookings')
  @UseGuards(JwtAuthGuard)
  async attachBooking(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string },
    @Body() input: AttachBookingInput,
  ) {
    const itinerary = await this.ownedItinerary(id, user.userId);
    if (itinerary.linkedBookings.some((link) => String(link.bookingId) === input.bookingId)) {
      throw new ConflictException('This booking is already attached to the itinerary');
    }
    const summary = input.type === 'flight'
      ? await this.flightSummary(input.bookingId, user.userId)
      : await this.hotelSummary(input.bookingId, user.userId);
    itinerary.linkedBookings.push({
      bookingId: new Types.ObjectId(input.bookingId),
      type: input.type,
      reference: summary.reference,
      summary: summary.summary,
      attachedAt: new Date(),
    } as never);
    await itinerary.save();
    return itinerary.linkedBookings.at(-1);
  }

  @Get(':id/bookings')
  @UseGuards(JwtAuthGuard)
  async listBookings(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const itinerary = await this.ownedItinerary(id, user.userId);
    return this.populateBookings(itinerary);
  }

  @Delete(':id/bookings/:bookingId')
  @UseGuards(JwtAuthGuard)
  async detachBooking(
    @Param('id') id: string,
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm removing the booking from the itinerary');
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const itinerary = await this.ownedItinerary(id, user.userId);
    const before = itinerary.linkedBookings.length;
    itinerary.linkedBookings = itinerary.linkedBookings.filter((link) => String(link.bookingId) !== bookingId) as never;
    if (itinerary.linkedBookings.length === before) throw new NotFoundException('Booking is not attached to this itinerary');
    await itinerary.save();
    return itinerary;
  }

  @Get(':id/pdf')
  @UseGuards(OptionalJwtAuthGuard)
  async exportPdf(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    const itinerary = await this.itineraries.findOne({ _id: id, hidden: false }).lean();
    if (!itinerary || (itinerary.visibility !== 'Public' && String(itinerary.ownerId) !== user?.userId)) {
      throw new NotFoundException('Itinerary not found');
    }
    const bytes = await buildItineraryPdf(itinerary as Itinerary & { _id: unknown });
    const name = (itinerary.title || 'itinerary').replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() || 'itinerary';
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}.pdf"`,
    });
    return new StreamableFile(Buffer.from(bytes));
  }

  @Post(':id/clone')
  @UseGuards(JwtAuthGuard)
  async clone(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const original = await this.itineraries.findOne({ _id: id, visibility: 'Public', hidden: false }).lean();
    if (!original) throw new NotFoundException('Public itinerary not found');
    const copy = await this.itineraries.create({
      ownerId: new Types.ObjectId(user.userId),
      title: original.title,
      countries: original.countries,
      startDate: original.startDate,
      days: original.days,
      visibility: 'Private',
      clonedFromAuthor: original.ownerId,
    });
    return copy;
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async edit(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() input: Partial<ItineraryInput> & { visibility?: string }) {
    if (input.visibility && !['Private', 'Public'].includes(input.visibility)) throw new BadRequestException('Choose Public or Private visibility');
    if (input.countries) this.validateCountries(input.countries);
    const updated = await this.itineraries.findOneAndUpdate({ _id: id, ownerId: user.userId }, input, { returnDocument: 'after', runValidators: true });
    if (!updated) throw new NotFoundException('Itinerary not found');
    return updated;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async remove(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the itinerary deletion to continue');
    const result = await this.itineraries.deleteOne({ _id: id, ownerId: user.userId });
    if (!result.deletedCount) throw new NotFoundException('Itinerary not found');
    return { message: 'Itinerary deleted' };
  }

  @Post(':id/days')
  @UseGuards(JwtAuthGuard)
  async addDay(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() day: { city: string; notes?: string }) {
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    if (itinerary.days.length >= 60) throw new NotFoundException('An itinerary can have at most 60 days');
    this.validateCity(day.city);
    itinerary.days.push({ number: itinerary.days.length + 1, city: day.city.trim(), notes: day.notes ?? '', activities: [], budget: [], transport: [] } as never);
    await itinerary.save();
    return itinerary.days.at(-1);
  }

  @Delete(':id/days/:dayNumber')
  @UseGuards(JwtAuthGuard)
  async removeDay(@Param('id') id: string, @Param('dayNumber') dayNumber: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the day deletion to continue');
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const index = Number(dayNumber) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= itinerary.days.length) throw new NotFoundException('Day not found');
    itinerary.days.splice(index, 1);
    itinerary.days.forEach((day, i) => { day.number = i + 1; });
    await itinerary.save();
    return itinerary;
  }

  @Patch(':id/days/:dayNumber/move')
  @UseGuards(JwtAuthGuard)
  async moveDay(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string,
    @CurrentUser() user: { userId: string }, @Body('position') position: number,
  ) {
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const from = Number(dayNumber) - 1;
    const to = Number(position) - 1;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= itinerary.days.length || to >= itinerary.days.length) {
      throw new BadRequestException('Choose a valid day position');
    }
    const [day] = itinerary.days.splice(from, 1);
    itinerary.days.splice(to, 0, day);
    itinerary.days.forEach((item, index) => { item.number = index + 1; });
    await itinerary.save();
    return itinerary;
  }

  @Patch(':id/days/:dayNumber')
  @UseGuards(JwtAuthGuard)
  async updateDay(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string,
    @CurrentUser() user: { userId: string }, @Body() changes: { city?: string; notes?: string },
  ) {
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const day = itinerary.days[Number(dayNumber) - 1];
    if (!day) throw new NotFoundException('Day not found');
    if (changes.city !== undefined) {
      this.validateCity(changes.city);
      day.city = changes.city.trim();
    }
    if (changes.notes !== undefined) day.notes = changes.notes;
    await itinerary.save();
    return day;
  }

  @Post(':id/days/:dayNumber/activities')
  @UseGuards(JwtAuthGuard)
  async addActivity(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string,
    @CurrentUser() user: { userId: string },
    @Body() activity: { name: string; description?: string; time?: string; cost?: number; currency?: string; images?: string[] },
  ) {
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const day = itinerary.days[Number(dayNumber) - 1];
    if (!day) throw new NotFoundException('Day not found');
    if (!activity.name?.trim() || (activity.cost !== undefined && activity.cost < 0)) {
      throw new BadRequestException('Enter a valid activity name and non-negative cost');
    }
    day.activities.push({ ...activity, name: activity.name.trim(), currency: activity.currency?.trim().toUpperCase(), images: this.validateActivityImages(activity.images ?? []) } as never);
    await itinerary.save();
    return day.activities.at(-1);
  }

  @Patch(':id/days/:dayNumber/activities/:activityIndex')
  @UseGuards(JwtAuthGuard)
  async editActivity(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string, @Param('activityIndex') activityIndex: string,
    @CurrentUser() user: { userId: string },
    @Body() changes: { name?: string; description?: string; time?: string; cost?: number; currency?: string; images?: string[] },
  ) {
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const activity = itinerary.days[Number(dayNumber) - 1]?.activities[Number(activityIndex)];
    if (!activity) throw new NotFoundException('Activity not found');
    if (changes.cost !== undefined && changes.cost < 0) throw new BadRequestException('Activity cost cannot be negative');
    if (changes.images !== undefined) changes.images = this.validateActivityImages(changes.images);
    if (changes.currency !== undefined) changes.currency = changes.currency.trim().toUpperCase();
    Object.assign(activity, changes);
    await itinerary.save();
    return activity;
  }

  @Post(':id/days/:dayNumber/activities/:activityIndex/images')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Add up to five images to an itinerary activity (ITN-10)',
    description: 'Use URLs returned by POST /api/uploads/image, or any absolute http(s) URL. `append: false` replaces the existing list.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        images: {
          type: 'array',
          items: { type: 'string', example: '/api/uploads/image/6b1be221647bdb7045af2671' },
          example: ['/api/uploads/image/6b1be221647bdb7045af2671'],
        },
        append: { type: 'boolean', example: true },
      },
      required: ['images'],
    },
  })
  async addActivityImages(
    @Param('id') id: string,
    @Param('dayNumber') dayNumber: string,
    @Param('activityIndex') activityIndex: string,
    @CurrentUser() user: { userId: string },
    @Body() body: { images: string[]; append?: boolean },
  ) {
    const { itinerary, activity } = await this.ownedActivity(id, dayNumber, activityIndex, user.userId);
    const images = this.validateActivityImages(body.images ?? []);
    const next = body.append === false ? images : [...activity.images, ...images];
    this.validateActivityImages(next);
    activity.images = next;
    await itinerary.save();
    return activity.images;
  }

  @Delete(':id/days/:dayNumber/activities/:activityIndex/images/:imageIndex')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Remove one image from an itinerary activity (ITN-10)' })
  async removeActivityImage(
    @Param('id') id: string,
    @Param('dayNumber') dayNumber: string,
    @Param('activityIndex') activityIndex: string,
    @Param('imageIndex') imageIndex: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the image deletion to continue');
    const { itinerary, activity } = await this.ownedActivity(id, dayNumber, activityIndex, user.userId);
    const index = Number(imageIndex);
    if (!Number.isInteger(index) || index < 0 || index >= activity.images.length) {
      throw new NotFoundException('Activity image not found');
    }
    activity.images.splice(index, 1);
    await itinerary.save();
    return activity.images;
  }

  @Delete(':id/days/:dayNumber/activities/:activityIndex')
  @UseGuards(JwtAuthGuard)
  async removeActivity(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string, @Param('activityIndex') activityIndex: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the activity deletion to continue');
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: user.userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    const day = itinerary.days[Number(dayNumber) - 1];
    if (!day || !day.activities[Number(activityIndex)]) throw new NotFoundException('Activity not found');
    day.activities.splice(Number(activityIndex), 1);
    await itinerary.save();
    return day;
  }

  @Post(':id/days/:dayNumber/budget')
  @UseGuards(JwtAuthGuard)
  async addBudget(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string,
    @CurrentUser() user: { userId: string },
    @Body() entry: { category: string; amount: number; currency: string },
  ) {
    const itinerary = await this.ownedItinerary(id, user.userId);
    const day = itinerary.days[Number(dayNumber) - 1];
    if (!day) throw new NotFoundException('Day not found');
    const categories = ['Food', 'Accommodation', 'In-city transport', 'Activities'];
    if (!categories.includes(entry.category) || !Number.isFinite(entry.amount) || entry.amount < 0 || !entry.currency?.trim()) {
      throw new BadRequestException('Enter a valid budget category, amount, and currency');
    }
    day.budget.push({ ...entry, currency: entry.currency.trim().toUpperCase() } as never);
    await itinerary.save();
    return day.budget;
  }

  @Post(':id/days/:dayNumber/transport')
  @UseGuards(JwtAuthGuard)
  async addTransport(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string,
    @CurrentUser() user: { userId: string },
    @Body() entry: { mode: string; fromCity: string; toCity: string; amount: number; currency: string },
  ) {
    const itinerary = await this.ownedItinerary(id, user.userId);
    const day = itinerary.days[Number(dayNumber) - 1];
    if (!day) throw new NotFoundException('Day not found');
    if (!entry.mode?.trim() || !entry.fromCity?.trim() || !entry.toCity?.trim() ||
        !Number.isFinite(entry.amount) || entry.amount < 0 || !entry.currency?.trim()) {
      throw new BadRequestException('Enter valid transport details and a non-negative cost');
    }
    day.transport.push({ ...entry, currency: entry.currency.trim().toUpperCase() } as never);
    await itinerary.save();
    return day.transport;
  }

  @Delete(':id/days/:dayNumber/budget/:entryIndex')
  @UseGuards(JwtAuthGuard)
  async removeBudget(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string, @Param('entryIndex') entryIndex: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the budget entry deletion to continue');
    const itinerary = await this.ownedItinerary(id, user.userId);
    const day = itinerary.days[Number(dayNumber) - 1];
    const index = Number(entryIndex);
    if (!day || !Number.isInteger(index) || index < 0 || index >= day.budget.length) throw new NotFoundException('Budget entry not found');
    day.budget.splice(index, 1);
    await itinerary.save();
    return day.budget;
  }

  @Delete(':id/days/:dayNumber/transport/:entryIndex')
  @UseGuards(JwtAuthGuard)
  async removeTransport(
    @Param('id') id: string, @Param('dayNumber') dayNumber: string, @Param('entryIndex') entryIndex: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the transport entry deletion to continue');
    const itinerary = await this.ownedItinerary(id, user.userId);
    const day = itinerary.days[Number(dayNumber) - 1];
    const index = Number(entryIndex);
    if (!day || !Number.isInteger(index) || index < 0 || index >= day.transport.length) throw new NotFoundException('Transport entry not found');
    day.transport.splice(index, 1);
    await itinerary.save();
    return day.transport;
  }

  private async flightSummary(bookingId: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const booking = await this.flightBookings.findOne({ _id: bookingId, userId, status: 'Confirmed' }).populate('flightId');
    if (!booking) throw new NotFoundException('Confirmed flight booking not found');
    const flight = booking.flightId as unknown as Flight;
    const date = flight?.departureAt ? new Date(flight.departureAt).toISOString().slice(0, 16).replace('T', ' ') : '';
    return {
      reference: booking.reference,
      summary: `${flight?.flightNumber ?? 'Flight'} ${flight?.departureAirport ?? ''} -> ${flight?.arrivalAirport ?? ''} on ${date}, ${booking.cabin}, ${booking.seats} seat(s)`,
    };
  }

  private async hotelSummary(bookingId: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const booking = await this.hotelBookings.findOne({ _id: bookingId, userId, status: 'Confirmed' }).populate('hotelId', 'name city');
    if (!booking) throw new NotFoundException('Confirmed hotel booking not found');
    const hotel = booking.hotelId as unknown as Hotel;
    const checkIn = new Date(booking.checkIn).toISOString().slice(0, 10);
    const checkOut = new Date(booking.checkOut).toISOString().slice(0, 10);
    return {
      reference: booking.reference,
      summary: `${hotel?.name ?? 'Hotel'} ${hotel?.city ?? ''}, ${checkIn} -> ${checkOut}, ${booking.rooms.length} room(s)`,
    };
  }

  private async populateBookings(itinerary: Itinerary & { _id?: unknown }) {
    return Promise.all((itinerary.linkedBookings ?? []).map(async (link) => {
      if (link.type === 'flight') {
        const booking = await this.flightBookings.findById(link.bookingId)
          .populate('flightId', 'flightNumber departureAirport arrivalAirport departureAt arrivalAt status').lean();
        return { ...link, booking };
      }
      const booking = await this.hotelBookings.findById(link.bookingId).populate('hotelId', 'name city').lean();
      return { ...link, booking };
    }));
  }

  private async ownedItinerary(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    const itinerary = await this.itineraries.findOne({ _id: id, ownerId: userId });
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    return itinerary;
  }

  private async visibleItinerary(id: string, user?: { userId: string; role?: string }) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    const itinerary = await this.itineraries.findOne({ _id: id }).lean();
    const isOwner = Boolean(itinerary && user?.userId && String(itinerary.ownerId) === user.userId);
    const isAdmin = user?.role === 'admin';
    if (!itinerary || (itinerary.hidden && !isOwner && !isAdmin) || (!itinerary.hidden && itinerary.visibility !== 'Public' && !isOwner && !isAdmin)) {
      throw new NotFoundException('Itinerary not found');
    }
    return itinerary;
  }

  private daysWithDates(itinerary: Itinerary) {
    return itinerary.days.map((day, index) => {
      const date = new Date(itinerary.startDate);
      date.setUTCDate(date.getUTCDate() + index);
      return { ...day, date: date.toISOString().slice(0, 10) };
    });
  }

  /**
   * Convert every itinerary cost into one currency using the backend FX gateway,
   * then return both the overall total and a per-category/per-day breakdown.
   */
  private async convertedBudget(
    days: Itinerary['days'],
    currencyInput: string,
    linkedBookings?: Itinerary['linkedBookings'],
  ) {
    const currency = this.exchangeRates.validateCode(currencyInput, 'Target currency');
    const amounts: { category: string; amount: number; from: string; day: number }[] = [];
    days.forEach((day) => {
      day.budget.forEach((entry) => amounts.push({ category: entry.category, amount: entry.amount, from: entry.currency, day: day.number }));
      day.activities.forEach((activity) => {
        if (activity.cost !== undefined) amounts.push({ category: 'Activities', amount: activity.cost, from: activity.currency ?? platformCurrencyCode(), day: day.number });
      });
      day.transport.forEach((entry) => amounts.push({ category: 'Intercity transport', amount: entry.amount, from: entry.currency, day: day.number }));
    });

    if (linkedBookings?.length) {
      const flightIds = linkedBookings.filter((l) => l.type === 'flight').map((l) => l.bookingId);
      const hotelIds = linkedBookings.filter((l) => l.type === 'hotel').map((l) => l.bookingId);
      const [flights, hotels] = await Promise.all([
        flightIds.length
          ? this.flightBookings.find({ _id: { $in: flightIds }, status: { $nin: ['Cancelled', 'Expired'] } }).select('total').lean()
          : [],
        hotelIds.length
          ? this.hotelBookings.find({ _id: { $in: hotelIds }, status: { $nin: ['Cancelled', 'Expired'] } }).select('total').lean()
          : [],
      ]);
      flights.forEach((b) => {
        if (b.total > 0) amounts.push({ category: 'Flight bookings', amount: b.total, from: platformCurrencyCode(), day: 0 });
      });
      hotels.forEach((b) => {
        if (b.total > 0) amounts.push({ category: 'Hotel bookings', amount: b.total, from: platformCurrencyCode(), day: 0 });
      });
    }

    const converted = await Promise.all(amounts.map(async (entry) => ({
      ...entry,
      ...(await this.exchangeRates.convert(entry.amount, entry.from, currency)),
    })));
    const categories: Record<string, number> = {};
    const byDay: Record<number, number> = {};
    for (const entry of converted) {
      categories[entry.category] = (categories[entry.category] ?? 0) + entry.result;
      if (entry.day > 0) {
        byDay[entry.day] = (byDay[entry.day] ?? 0) + entry.result;
      }
    }
    const rateDate = converted.find((entry) => typeof entry.date === 'string' && entry.date)?.date ?? null;
    return {
      currency,
      rateDate,
      total: Math.round(Object.values(categories).reduce((sum, value) => sum + value, 0) * 100) / 100,
      categories,
      byDay,
      entries: converted.map((entry) => ({
        category: entry.category,
        day: entry.day,
        original: { amount: entry.amount, currency: entry.from },
        converted: { amount: entry.result, currency },
        rate: entry.rate,
        date: entry.date ?? null,
      })),
    };
  }

  private validateActivityImages(images: string[]) {
    if (!Array.isArray(images) || images.length > 5) {
      throw new BadRequestException('An activity can have at most 5 images');
    }
    if (images.some((image) => typeof image !== 'string' || !/^(\/uploads\/[A-Za-z0-9._-]+|\/api\/uploads\/image\/[a-f0-9]{24}|https?:\/\/\S+)$/.test(image.trim()))) {
      throw new BadRequestException('Images must be absolute http(s) URLs or an uploaded image path');
    }
    return images.map((image) => image.trim());
  }

  private async ownedActivity(id: string, dayNumber: string, activityIndex: string, userId: string) {
    const itinerary = await this.ownedItinerary(id, userId);
    const day = itinerary.days[Number(dayNumber) - 1];
    const activity = day?.activities[Number(activityIndex)];
    if (!activity) throw new NotFoundException('Activity not found');
    return { itinerary, activity };
  }

  private validateCountries(countries: string[]) {
    if (!countries.length || countries.some((code) => !this.referenceData.hasAirportCountryCode(code))) {
      throw new BadRequestException('Choose countries from the uploaded airport dataset');
    }
  }

  private cityIdVariants(cities: string[]) {
    return [...new Set(cities.flatMap((city) => [city, city.toLowerCase(), city.toUpperCase()]).filter(Boolean))];
  }

  private validateCity(city: string) {
    if (!city?.trim() || !this.referenceData.hasAirportCityId(city.trim())) {
      throw new BadRequestException('Choose a city id from the uploaded airport dataset');
    }
  }

  private budgetSummary(days: Itinerary['days']) {
    const summary: Record<string, Record<string, number>> = {};
    days.forEach((day) => {
      const add = (category: string, amount: number, currency: string) => {
        summary[currency] ??= {};
        summary[currency][category] = (summary[currency][category] ?? 0) + amount;
      };
      day.budget.forEach((entry) => add(entry.category, entry.amount, entry.currency));
      day.activities.forEach((activity) => { if (activity.cost !== undefined) add('Activities', activity.cost, activity.currency ?? platformCurrencyCode()); });
      day.transport.forEach((entry) => add('Intercity transport', entry.amount, entry.currency));
    });
    return summary;
  }

  private cityGroups(days: Itinerary['days']) {
    const groups: { city: string; firstDay: number; lastDay: number; days: number; budgetByCurrency: Record<string, number> }[] = [];
    days.forEach((day) => {
      const last = groups.at(-1);
      const group = last?.city === day.city
        ? last
        : { city: day.city, firstDay: day.number, lastDay: day.number, days: 0, budgetByCurrency: {} };
      if (group !== last) groups.push(group);
      group.lastDay = day.number;
      group.days += 1;
      const add = (currency: string, amount: number) => {
        group.budgetByCurrency[currency] = (group.budgetByCurrency[currency] ?? 0) + amount;
      };
      day.budget.forEach((entry) => add(entry.currency, entry.amount));
      day.activities.forEach((activity) => { if (activity.cost !== undefined) add(activity.currency ?? platformCurrencyCode(), activity.cost); });
      day.transport.forEach((entry) => add(entry.currency, entry.amount));
    });
    return groups;
  }
}
