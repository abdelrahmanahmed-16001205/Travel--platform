import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiOperation, ApiParam, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { randomBytes } from 'crypto';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Flight } from '../flights/flight.schema';
import { MailService } from '../mail/mail.service';
import { Notification } from '../notifications/notification.schema';
import { User } from '../users/schemas/user.schema';
import { FlightBooking } from './flight-booking.schema';
import { PaymentsService } from '../payments/payments.service';
import { runAtomic } from '../common/transaction';
import { buildETicketPdf, type ETicketDocument } from './e-ticket-pdf';

class HoldFlightDto {
  @ApiProperty({ example: '6afd09a06116dfa5f7f324c0' })
  @IsString() flightId: string;
  @ApiProperty({ example: 'Economy', enum: ['Economy', 'Premium Economy', 'Business', 'First'] })
  @IsIn(['Economy', 'Premium Economy', 'Business', 'First']) cabin: string;
  @ApiProperty({ example: 2 })
  @IsInt() @Min(1) @Max(9) seats: number;
  @ApiProperty({ example: true })
  @IsBoolean() policiesAccepted: boolean;
  @ApiProperty({ example: '6afd09a06116dfa5f7f324c1', required: false, description: 'Return flight for a round-trip booking (FLT-12a)' })
  @IsOptional() @IsString() returnFlightId?: string;
  @ApiProperty({ example: 'Economy', enum: ['Economy', 'Premium Economy', 'Business', 'First'], required: false })
  @IsOptional() @IsIn(['Economy', 'Premium Economy', 'Business', 'First']) returnCabin?: string;
}

class PassengerInput {
  @ApiProperty({ example: 'Sarah Chen' })
  @IsString() @MinLength(1) fullName: string;
  @ApiProperty({ example: '1990-04-12' })
  @IsDateString() dateOfBirth: string;
  @ApiProperty({ example: 'X1234567' })
  @IsString() @MinLength(1) passportNumber: string;
  @ApiProperty({ example: 1, required: false })
  @IsOptional() @IsInt() @Min(0) extraBags?: number;
  @ApiProperty({ example: 12, required: false })
  @IsOptional() @IsNumber() @Min(0) extraBagWeightKg?: number;
}

class PassengersInput {
  @ApiProperty({ type: [PassengerInput] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => PassengerInput) passengers: PassengerInput[];
}

class SeatSelectionInput {
  @ApiProperty({ type: [String], example: ['1A', '1B'] })
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) seats: string[];
  @ApiProperty({ example: 'outbound', enum: ['outbound', 'return'], required: false })
  @IsOptional() @IsIn(['outbound', 'return']) leg?: 'outbound' | 'return';
}

class ChangeFlightInput {
  @ApiProperty({ example: '6afd09a06116dfa5f7f324c0' })
  @IsString() newFlightId: string;
  @ApiProperty({ example: 'Economy', enum: ['Economy', 'Premium Economy', 'Business', 'First'], required: false })
  @IsOptional() @IsIn(['Economy', 'Premium Economy', 'Business', 'First']) cabin?: string;
  @ApiProperty({ example: true })
  @IsBoolean() confirm: boolean;
}

@ApiTags('Flight bookings')
@Controller('flight-bookings')
@UseGuards(JwtAuthGuard)
export class FlightBookingsController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly payments: PaymentsService,
    private readonly mail: MailService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List your flight bookings (FLT-25)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: 'Confirmed' })
  async list(
    @CurrentUser() user: { userId: string },
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Query('status') status?: string,
  ) {
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const filter: Record<string, unknown> = { userId: user.userId };
    if (status) filter.status = status;
    const [items, total] = await Promise.all([
      this.bookings.find(filter).populate('flightId').sort({ createdAt: -1 })
        .skip((pageNo - 1) * pageSize).limit(pageSize).lean(),
      this.bookings.countDocuments(filter),
    ]);
    const withPayment = await Promise.all(items.map(async (booking) => ({
      ...booking,
      ...(await this.payments.bookingPaymentStatus('FlightBooking', String(booking._id))),
    })));
    return { items: withPayment, page: pageNo, pageSize, total };
  }

  @Post()
  @ApiOperation({
    summary: 'Create a flight booking (FLT-19, FLT-21)',
    description: 'Creates the same inventory-protected hold as `/hold`, and optionally stores passenger details in one request.',
  })
  async create(
    @CurrentUser() user: { userId: string },
    @Body() input: HoldFlightDto & { passengers?: PassengerInput[] },
  ) {
    const booking = await this.createHold(user, input);
    if (input.passengers?.length) {
      await this.addPassengers(String((booking as unknown as { _id: Types.ObjectId })._id), user, { passengers: input.passengers });
    }
    return this.bookings.findById((booking as unknown as { _id: Types.ObjectId })._id);
  }

  @Post('hold')
  async hold(@CurrentUser() user: { userId: string }, @Body() input: HoldFlightDto) {
    return this.createHold(user, input);
  }

  private async createHold(user: { userId: string }, input: HoldFlightDto) {
    if (!input.policiesAccepted) throw new BadRequestException('Accept the airline policies before continuing');
    const roundTrip = Boolean(input.returnFlightId || input.returnCabin);
    if (roundTrip && (!input.returnFlightId || !input.returnCabin)) {
      throw new BadRequestException('Provide both the return flight and its cabin for a round-trip booking');
    }
    if (roundTrip && input.returnFlightId === input.flightId) {
      throw new BadRequestException('Choose a different flight for the return leg');
    }
    return runAtomic(this.connection, async (session) => {
      const outbound = await this.holdSeats(session, input.flightId, input.cabin, input.seats);
      const outboundCabin = outbound.cabins.find((item) => item.category === input.cabin)!;
      const segments: {
        flightId: Types.ObjectId; cabin: string; seats: number; total: number; seatNumbers: string[];
      }[] = [{
        flightId: outbound._id,
        cabin: input.cabin,
        seats: input.seats,
        total: this.round2(outboundCabin.price * input.seats),
        seatNumbers: [],
      }];
      let returnFlight: (Flight & { _id: Types.ObjectId }) | null = null;
      if (roundTrip) {
        returnFlight = await this.holdSeats(session, input.returnFlightId!, input.returnCabin!, input.seats);
        const returnCabin = returnFlight.cabins.find((item) => item.category === input.returnCabin)!;
        segments.push({
          flightId: returnFlight._id,
          cabin: input.returnCabin!,
          seats: input.seats,
          total: this.round2(returnCabin.price * input.seats),
          seatNumbers: [],
        });
      }
      const total = this.round2(segments.reduce((sum, segment) => sum + segment.total, 0));
      const [created] = await this.bookings.create([{
        reference: `FL-${randomBytes(5).toString('hex').toUpperCase()}`,
        userId: new Types.ObjectId(user.userId), flightId: outbound._id,
        cabin: input.cabin,
        returnFlightId: returnFlight?._id,
        returnCabin: returnFlight ? input.returnCabin : undefined,
        segments,
        seats: input.seats, total,
        status: 'Pending Payment', holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        policiesAccepted: true, policiesAcceptedAt: new Date(),
      }], { session });
      return created;
    });
  }

  /** Atomically hold `seats` in one cabin of one flight, returning the updated flight. */
  private async holdSeats(session: ClientSession | undefined, flightId: string, cabin: string, seats: number) {
    const query = this.flights.findOneAndUpdate({
      _id: flightId,
      status: 'Scheduled',
      $expr: {
        $let: {
          vars: { cabin: { $arrayElemAt: [{ $filter: { input: '$cabins', as: 'item', cond: { $eq: ['$$item.category', cabin] } } }, 0] } },
          in: { $gte: [{ $subtract: ['$$cabin.seats', { $add: ['$$cabin.bookedSeats', '$$cabin.heldSeats'] }] }, seats] },
        },
      },
    }, { $inc: { 'cabins.$[cabin].heldSeats': seats } }, {
      returnDocument: 'after', arrayFilters: [{ 'cabin.category': cabin }],
    });
    if (session) query.session(session);
    const flight = await query;
    if (!flight) throw new BadRequestException('Those seats are no longer available');
    return flight;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  @Get('mine')
  async mine(@CurrentUser() user: { userId: string }) {
    const bookings = await this.bookings.find({ userId: user.userId }).populate('flightId').sort({ createdAt: -1 }).lean();
    const withPayment = await Promise.all(bookings.map(async (booking) => ({
      ...booking,
      ...(await this.payments.bookingPaymentStatus('FlightBooking', String(booking._id))),
    })));
    const upcoming = withPayment.filter((booking) => {
      const flight = booking.flightId as unknown as Flight | null;
      return ['Confirmed', 'Pending Payment'].includes(booking.status) &&
        Boolean(flight?.departureAt && flight.departureAt > new Date());
    });
    const past = withPayment.filter((booking) => {
      const flight = booking.flightId as unknown as Flight | null;
      return booking.status === 'Completed' || Boolean(flight?.arrivalAt && flight.arrivalAt <= new Date());
    });
    const cancelled = withPayment.filter((booking) => ['Cancelled', 'Expired'].includes(booking.status));
    return { upcoming, past, cancelled };
  }

  @Get(':bookingId/seats')
  async seatMap(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Query('leg') leg?: string,
  ) {
    const booking = await this.selectionBooking(bookingId, user.userId);
    const legName = leg === 'return' ? 'return' : 'outbound';
    const target = this.segmentOf(booking, legName);
    const flight = await this.flights.findById(target.flightId);
    if (!flight) throw new NotFoundException('Flight not found');
    const cabin = flight.cabins.find((item) => item.category === target.cabin);
    if (!cabin) throw new BadRequestException('Cabin is no longer available');
    const all = this.buildSeatMap(cabin.seats);
    const selected = target.seatNumbers ?? [];
    const taken = await this.takenSeats(booking, target.flightId, target.cabin);
    return {
      bookingId: String(booking._id),
      leg: legName,
      flightId: String(flight._id),
      cabin: target.cabin,
      seatCount: target.seats,
      selected,
      available: all.filter((seat) => !taken.includes(seat) || selected.includes(seat)),
      taken: taken.filter((seat) => !selected.includes(seat)),
    };
  }

  @Patch(':bookingId/seats')
  async assignSeats(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: SeatSelectionInput,
  ) {
    return runAtomic(this.connection, async (session) => {
      const booking = await this.selectionBooking(bookingId, user.userId, session);
      const legName = input.leg === 'return' ? 'return' : 'outbound';
      const target = this.segmentOf(booking, legName);
      const flightQuery = this.flights.findById(target.flightId);
      if (session) flightQuery.session(session);
      const flight = await flightQuery;
      if (!flight) throw new NotFoundException('Flight not found');
      const cabin = flight.cabins.find((item) => item.category === target.cabin);
      if (!cabin) throw new BadRequestException('Cabin is no longer available');

      const seats = input.seats.map((seat) => seat.trim().toUpperCase());
      if (seats.length !== target.seats) {
        throw new BadRequestException(`Choose exactly ${target.seats} seat(s) for this booking`);
      }
      if (new Set(seats).size !== seats.length) throw new BadRequestException('Choose each seat only once');
      const all = this.buildSeatMap(cabin.seats);
      const invalid = seats.filter((seat) => !all.includes(seat));
      if (invalid.length) throw new BadRequestException(`Unknown seat(s) for this cabin: ${invalid.join(', ')}`);
      const taken = await this.takenSeats(booking, target.flightId, target.cabin, session);
      const conflict = seats.filter((seat) => taken.includes(seat));
      if (conflict.length) throw new BadRequestException(`Seat(s) already taken: ${conflict.join(', ')}`);

      // Two laptops can read `taken` in the same instant, before either saves.
      // Writing the flight inside the transaction makes the second transaction
      // conflict; it retries, re-reads and is refused instead of double-booking.
      await this.flights.updateOne({ _id: flight._id }, { $inc: { seatMapVersion: 1 } }, { session });
      if (booking.segments?.length) {
        const index = legName === 'return' ? 1 : 0;
        if (!booking.segments[index]) booking.segments[index] = { flightId: target.flightId, cabin: target.cabin, seats: target.seats, total: 0, seatNumbers: [] } as never;
        booking.segments[index].seatNumbers = seats;
      }
      if (legName === 'outbound') booking.seatNumbers = seats;
      await booking.save({ session });
      return booking;
    });
  }

  @Patch(':bookingId/seat')
  async seatAlias(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: SeatSelectionInput,
  ) {
    return this.assignSeats(bookingId, user, input);
  }

  @Patch(':bookingId/change-flight')
  async changeFlightAlias(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: ChangeFlightInput,
  ) {
    return this.changeFlight(bookingId, user, input);
  }

  @Post(':bookingId/change')
  async changeFlight(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: ChangeFlightInput,
  ) {
    if (input.confirm !== true) throw new BadRequestException('Confirm the flight change to continue');
    if (!Types.ObjectId.isValid(bookingId) || !Types.ObjectId.isValid(input.newFlightId)) {
      throw new BadRequestException('Enter valid booking and flight ids');
    }
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId, status: 'Confirmed' }).populate('flightId');
    if (!booking) throw new NotFoundException('Confirmed booking not found');
    const oldFlight = booking.flightId as unknown as Flight & { _id: Types.ObjectId };
    if (!oldFlight?._id) throw new NotFoundException('Flight not found');
    if (oldFlight.departureAt <= new Date()) throw new BadRequestException('A flight cannot be changed after departure');
    if (String(oldFlight._id) === input.newFlightId) throw new BadRequestException('Choose a different flight');

    const newFlight = await this.flights.findOne({ _id: input.newFlightId, status: 'Scheduled' });
    if (!newFlight) throw new NotFoundException('Available flight not found');
    if (newFlight.departureAt <= new Date()) throw new BadRequestException('The new flight has already departed');
    if (newFlight.departureAirport !== oldFlight.departureAirport || newFlight.arrivalAirport !== oldFlight.arrivalAirport) {
      throw new BadRequestException('The new flight must serve the same route');
    }
    const cabinName = input.cabin ?? booking.cabin;
    const newCabin = newFlight.cabins.find((item) => item.category === cabinName);
    if (!newCabin) throw new BadRequestException('The selected cabin is not available on the new flight');
    if (newCabin.seats - newCabin.bookedSeats - newCabin.heldSeats < booking.seats) {
      throw new BadRequestException('Not enough seats left in that cabin');
    }

    const returnFlight = booking.returnFlightId ? await this.flights.findById(booking.returnFlightId) : null;
    const returnCabin = returnFlight && booking.returnCabin
      ? returnFlight.cabins.find((item) => item.category === booking.returnCabin)
      : undefined;
    const returnFare = returnCabin?.price ?? 0;
    const fareTotal = booking.passengers.length
      ? booking.passengers.reduce(
          (sum, passenger) => sum + (newCabin.price + returnFare) * (passenger.type === 'infant' ? 0.1 : 1),
          0,
        )
      : (newCabin.price + returnFare) * booking.seats;
    const baggageTotal = booking.passengers.reduce(
      (sum, passenger) => sum + (passenger.extraBags ?? 0) * (newFlight.extraBagPrice + (returnFlight?.extraBagPrice ?? 0)),
      0,
    );
    const newTotal = Math.round((fareTotal + baggageTotal) * 100) / 100;
    const previousTotal = booking.total;
    const outboundFareTotal = booking.passengers.length
      ? booking.passengers.reduce((sum, passenger) => sum + newCabin.price * (passenger.type === 'infant' ? 0.1 : 1), 0)
      : newCabin.price * booking.seats;

    let updated: (FlightBooking & { _id: Types.ObjectId }) | null = null;
    await runAtomic(this.connection, async (session) => {
      const released = await this.flights.updateOne(
        { _id: oldFlight._id, 'cabins.category': booking.cabin },
        { $inc: { 'cabins.$[cabin].bookedSeats': -booking.seats } },
        { session, arrayFilters: [{ 'cabin.category': booking.cabin, 'cabin.bookedSeats': { $gte: booking.seats } }] },
      );
      if (!released.modifiedCount) throw new BadRequestException('Could not release the seats on the current flight');

      const acquired = await this.flights.findOneAndUpdate({
        _id: newFlight._id,
        status: 'Scheduled',
        $expr: {
          $let: {
            vars: { cabin: { $arrayElemAt: [{ $filter: { input: '$cabins', as: 'item', cond: { $eq: ['$$item.category', cabinName] } } }, 0] } },
            in: { $gte: [{ $subtract: ['$$cabin.seats', { $add: ['$$cabin.bookedSeats', '$$cabin.heldSeats'] }] }, booking.seats] },
          },
        },
      }, { $inc: { 'cabins.$[cabin].bookedSeats': booking.seats } }, {
        returnDocument: 'after', session, arrayFilters: [{ 'cabin.category': cabinName }],
      });
      if (!acquired) throw new BadRequestException('Those seats are no longer available');

      const changes: Record<string, unknown> = {
        flightId: newFlight._id, cabin: cabinName, total: newTotal, seatNumbers: [],
      };
      if (booking.segments?.length) {
        changes['segments.0.flightId'] = newFlight._id;
        changes['segments.0.cabin'] = cabinName;
        changes['segments.0.total'] = Math.round(outboundFareTotal * 100) / 100;
        changes['segments.0.seatNumbers'] = [];
      }
      updated = await this.bookings.findOneAndUpdate(
        { _id: booking._id, status: 'Confirmed' },
        { $set: changes },
        { returnDocument: 'after', session },
      ) as FlightBooking & { _id: Types.ObjectId } | null;
    });

    if (!updated) throw new BadRequestException('This booking has already changed');
    const refundAmount = newTotal < previousTotal ? Math.round((previousTotal - newTotal) * 100) / 100 : 0;
    const refund = refundAmount > 0
      ? await this.payments.refundBooking('FlightBooking', booking.id, refundAmount)
      : null;
    await this.notifyChange(updated, oldFlight, newFlight, cabinName);
    return {
      booking: updated,
      change: {
        previousFlight: oldFlight.flightNumber,
        newFlight: newFlight.flightNumber,
        cabin: cabinName,
        previousTotal,
        newTotal,
        priceDifference: Math.round((newTotal - previousTotal) * 100) / 100,
        ...(refundAmount > 0 ? { refundAmount, ...refund } : {}),
      },
      message: refundAmount > 0
        ? `Flight changed. A refund of ${refundAmount} has been issued.`
        : 'Flight changed. Any fare difference is shown above.',
    };
  }

  @Get(':bookingId/e-ticket')
  @ApiOperation({
    summary: 'Get the e-ticket for a confirmed flight booking (FLT-23)',
    description: 'Returns a ticket document with a unique ticket number, booking reference, flight, passenger and seat details.',
  })
  @ApiParam({ name: 'bookingId', example: '6afdb5a8cbc198d7b789eae4' })
  async eticket(@Param('bookingId') bookingId: string, @CurrentUser() user: { userId: string }) {
    return this.ticketFor(bookingId, user.userId);
  }

  @Get(':bookingId/e-ticket.pdf')
  @ApiOperation({
    summary: 'Download the e-ticket as a PDF (FLT-23)',
  })
  @ApiParam({ name: 'bookingId', example: '6afdb5a8cbc198d7b789eae4' })
  async eticketPdf(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Res() response: Response,
  ) {
    const ticket = await this.ticketFor(bookingId, user.userId);
    const bytes = await buildETicketPdf(ticket as ETicketDocument);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="e-ticket-${ticket.reference}.pdf"`,
      'Content-Length': String(bytes.length),
    });
    response.send(Buffer.from(bytes));
  }

  private async ticketFor(bookingId: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const booking = await this.bookings.findOne({ _id: bookingId, userId })
      .populate('flightId').lean();
    if (!booking) throw new NotFoundException('Booking not found');
    if (!['Confirmed', 'Completed'].includes(booking.status)) {
      throw new BadRequestException('An e-ticket is issued after payment confirmation');
    }
    const flight = booking.flightId as unknown as Flight;
    const returnFlight = booking.returnFlightId
      ? await this.flights.findById(booking.returnFlightId).lean() as unknown as (Flight & { _id: Types.ObjectId }) | null
      : null;
    const flightSummary = (value: Flight & { _id?: Types.ObjectId }) => value ? {
      id: String(value._id ?? ''),
      flightNumber: value.flightNumber,
      departureAirport: value.departureAirport,
      arrivalAirport: value.arrivalAirport,
      departureAt: value.departureAt,
      arrivalAt: value.arrivalAt,
    } : null;
    return {
      ticketNumber: `ET-${booking.reference.replace(/^FL-/, '')}-${String(booking.seats).padStart(2, '0')}`,
      reference: booking.reference,
      status: booking.status,
      issuedAt: new Date().toISOString(),
      passengerCount: booking.passengers.length || booking.seats,
      passengers: booking.passengers,
      seats: booking.seatNumbers,
      flight: flightSummary(flight),
      returnFlight: flightSummary(returnFlight as Flight & { _id?: Types.ObjectId }),
      returnCabin: booking.returnCabin,
      returnSeats: booking.segments?.[1]?.seatNumbers ?? [],
      cabin: booking.cabin,
      total: booking.total,
      ...(await this.payments.bookingPaymentStatus('FlightBooking', bookingId)),
    };
  }

  @Get(':bookingId')
  @ApiOperation({ summary: 'Get one of your flight bookings (FLT-25)' })
  async detail(@Param('bookingId') bookingId: string, @CurrentUser() user: { userId: string }) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId })
      .populate('flightId').populate('returnFlightId').lean();
    if (!booking) throw new NotFoundException('Booking not found');
    return { ...booking, ...(await this.payments.bookingPaymentStatus('FlightBooking', bookingId)) };
  }

  @Get(':bookingId/refund-quote')
  async refundQuote(@Param('bookingId') bookingId: string, @CurrentUser() user: { userId: string }) {
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId, status: 'Confirmed' }).populate('flightId');
    if (!booking) throw new NotFoundException('Confirmed booking not found');
    const flight = booking.flightId as unknown as Flight;
    if (flight.departureAt <= new Date()) throw new BadRequestException('A flight cannot be cancelled after departure');
    const daysLeft = Math.floor((flight.departureAt.getTime() - Date.now()) / 86_400_000);
    const tier = flight.cancellationTiers.filter((item) => item.daysBefore <= daysLeft)
      .sort((a, b) => b.daysBefore - a.daysBefore)[0];
    const refundPercent = tier?.refundPercent ?? 0;
    return { reference: booking.reference, total: booking.total, refundPercent, refundAmount: Math.round(booking.total * refundPercent) / 100 };
  }

  @Post(':bookingId/cancel')
  async cancel(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the cancellation to continue');
    const quote = await this.refundQuote(bookingId, user);
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId, status: 'Confirmed' });
    if (!booking) throw new NotFoundException('Confirmed booking not found');
    let refund: { refundStatus: string; refundId?: string } = { refundStatus: 'Not applicable' };
    if (quote.refundAmount > 0) {
      refund = await this.payments.refundBooking('FlightBooking', booking.id, quote.refundAmount);
    }

    await runAtomic(this.connection, async (session) => {
      const cancelled = await this.bookings.updateOne(
        { _id: booking._id, status: 'Confirmed' }, { $set: { status: 'Cancelled' } }, { session },
      );
      if (!cancelled.modifiedCount) throw new BadRequestException('This booking has already changed');
      const legs = booking.segments?.length
        ? booking.segments
        : [{ flightId: booking.flightId, cabin: booking.cabin, seats: booking.seats }];
      for (const leg of legs) {
        const inventory = await this.flights.updateOne(
          { _id: leg.flightId },
          { $inc: { 'cabins.$[cabin].bookedSeats': -leg.seats } },
          { session, arrayFilters: [{ 'cabin.category': leg.cabin, 'cabin.bookedSeats': { $gte: leg.seats } }] },
        );
        if (!inventory.modifiedCount) throw new BadRequestException('Could not release the booked seats');
      }
    });
    return { reference: booking.reference, status: 'Cancelled', refundAmount: quote.refundAmount, ...refund };
  }

  @Patch(':bookingId/passengers')
  async addPassengers(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: PassengersInput,
  ) {
    const booking = await this.bookings.findOne({
      _id: bookingId, userId: user.userId, status: 'Pending Payment', holdExpiresAt: { $gt: new Date() },
    });
    if (!booking) throw new NotFoundException('Active booking hold not found');
    const flight = await this.flights.findById(booking.flightId);
    if (!flight) throw new NotFoundException('Flight not found');
    const cabin = flight.cabins.find((item) => item.category === booking.cabin);
    if (!cabin) throw new BadRequestException('Cabin is no longer available');
    const returnFlight = booking.returnFlightId ? await this.flights.findById(booking.returnFlightId) : null;
    if (booking.returnFlightId && !returnFlight) throw new NotFoundException('Return flight not found');
    const returnCabin = returnFlight && booking.returnCabin
      ? returnFlight.cabins.find((item) => item.category === booking.returnCabin)
      : undefined;
    if (booking.returnFlightId && !returnCabin) throw new BadRequestException('Return cabin is no longer available');

    const passengers = input.passengers.map((passenger) => {
      const birthDate = new Date(passenger.dateOfBirth);
      if (birthDate >= flight.departureAt) throw new BadRequestException('Passenger date of birth must be before departure');
      const age = this.ageAt(birthDate, flight.departureAt);
      const type: 'adult' | 'child' | 'infant' = age < 2 ? 'infant' : age < 12 ? 'child' : 'adult';
      const extraBags = passenger.extraBags ?? 0;
      const bagWeight = passenger.extraBagWeightKg ?? 0;
      if (extraBags > flight.maxExtraBags || (extraBags > 0 && bagWeight > cabin.bagWeightKg)) {
        throw new BadRequestException('Extra baggage exceeds the airline limit');
      }
      return { ...passenger, dateOfBirth: birthDate, type, extraBags, extraBagWeightKg: bagWeight };
    });
    const adults = passengers.filter((passenger) => passenger.type === 'adult').length;
    const infants = passengers.filter((passenger) => passenger.type === 'infant').length;
    const seated = passengers.length - infants;
    if (!adults || infants > adults) throw new BadRequestException('Include an adult for every infant');
    if (seated !== booking.seats) throw new BadRequestException('Passenger count must match the held seats');

    const fareTotal = passengers.reduce(
      (total, passenger) => total + (cabin.price + (returnCabin?.price ?? 0)) * (passenger.type === 'infant' ? 0.1 : 1),
      0,
    );
    const baggagePrice = flight.extraBagPrice + (returnFlight?.extraBagPrice ?? 0);
    const baggageTotal = passengers.reduce((total, passenger) => total + passenger.extraBags * baggagePrice, 0);
    booking.passengers = passengers;
    booking.total = this.round2(fareTotal + baggageTotal);
    const segmentTotal = (price: number) =>
      this.round2(passengers.reduce((total, passenger) => total + price * (passenger.type === 'infant' ? 0.1 : 1), 0));
    if (booking.segments?.length) {
      booking.segments[0].total = segmentTotal(cabin.price);
      if (booking.segments[1] && returnCabin) booking.segments[1].total = segmentTotal(returnCabin.price);
    }
    await booking.save();
    return booking;
  }

  private async selectionBooking(bookingId: string, userId: string, session?: ClientSession) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid booking id');
    const query = this.bookings.findOne({
      _id: bookingId,
      userId,
      $or: [
        { status: 'Confirmed' },
        { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
      ],
    });
    if (session) query.session(session);
    const booking = await query;
    if (!booking) throw new NotFoundException('Active booking not found');
    return booking;
  }

  private segmentOf(
    booking: FlightBooking & { _id: Types.ObjectId },
    leg: 'outbound' | 'return',
  ): { flightId: Types.ObjectId; cabin: string; seats: number; seatNumbers: string[] } {
    if (leg === 'return') {
      if (!booking.returnFlightId || !booking.returnCabin) {
        throw new BadRequestException('This booking has no return segment');
      }
      return booking.segments?.[1] ?? {
        flightId: booking.returnFlightId,
        cabin: booking.returnCabin,
        seats: booking.seats,
        seatNumbers: [],
      };
    }
    return booking.segments?.[0] ?? {
      flightId: booking.flightId,
      cabin: booking.cabin,
      seats: booking.seats,
      seatNumbers: booking.seatNumbers ?? [],
    };
  }

  private async takenSeats(
    booking: FlightBooking & { _id: Types.ObjectId },
    flightId: Types.ObjectId | string,
    cabin: string,
    session?: ClientSession,
  ) {
    const query = this.bookings.find({
      _id: { $ne: booking._id },
      $or: [
        { flightId, cabin },
        { returnFlightId: flightId, returnCabin: cabin },
      ],
      $and: [{
        $or: [
          { status: 'Confirmed' },
          { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
        ],
      }],
    }).select('flightId cabin returnFlightId returnCabin segments seatNumbers').lean();
    if (session) query.session(session);
    const others = await query as unknown as Array<{
      flightId?: Types.ObjectId | string;
      cabin?: string;
      returnFlightId?: Types.ObjectId | string;
      returnCabin?: string;
      seatNumbers?: string[];
      segments?: { seatNumbers?: string[] }[];
    }>;
    const target = String(flightId);
    const seats: string[] = [];
    for (const other of others) {
      if (String(other.flightId ?? '') === target && other.cabin === cabin) {
        seats.push(...(other.segments?.[0]?.seatNumbers ?? other.seatNumbers ?? []));
      }
      if (other.returnFlightId && String(other.returnFlightId) === target && other.returnCabin === cabin) {
        seats.push(...(other.segments?.[1]?.seatNumbers ?? []));
      }
    }
    return [...new Set(seats)];
  }

  private buildSeatMap(seatCount: number) {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    return Array.from({ length: seatCount }, (_, index) => `${Math.floor(index / 6) + 1}${letters[index % 6]}`);
  }

  private async notifyChange(booking: FlightBooking, oldFlight: Flight, newFlight: Flight & { _id: Types.ObjectId }, cabin: string) {
    const when = newFlight.departureAt.toISOString().slice(0, 16).replace('T', ' ');
    const bookingId = String((booking as unknown as { _id: unknown })._id);
    await this.notifications.create({
      userId: booking.userId,
      type: 'flight-change',
      message: `Booking ${booking.reference} changed from ${oldFlight.flightNumber} to ${newFlight.flightNumber} (${cabin}) departing ${when}.`,
      data: { bookingId, reference: booking.reference, flightId: String(newFlight._id) },
    });
    const user = await this.users.findById(booking.userId).select('name email').lean();
    if (user?.email) {
      await this.mail.send({
        to: user.email,
        subject: `Flight change confirmed - ${booking.reference}`,
        body: [
          `Hello ${user.name ?? 'traveller'},`,
          '',
          `Your booking ${booking.reference} now flies on ${newFlight.flightNumber} (${cabin}).`,
          `Departure: ${when}`,
          `Route: ${newFlight.departureAirport} -> ${newFlight.arrivalAirport}`,
          '',
          'Please check your booking for the updated fare and seat selection.',
        ].join('\n'),
        purpose: 'flight-change',
      });
    }
  }

  private ageAt(birthDate: Date, travelDate: Date) {
    let years = travelDate.getUTCFullYear() - birthDate.getUTCFullYear();
    const beforeBirthday = travelDate.getUTCMonth() < birthDate.getUTCMonth() ||
      (travelDate.getUTCMonth() === birthDate.getUTCMonth() && travelDate.getUTCDate() < birthDate.getUTCDate());
    if (beforeBirthday) years -= 1;
    return years;
  }
}
