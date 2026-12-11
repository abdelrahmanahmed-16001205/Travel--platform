import {
  BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, NotFoundException,
  Param, Post, Req, ServiceUnavailableException, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Flight } from '../flights/flight.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Payment } from './payment.schema';
import { Connection, Model, Types } from 'mongoose';
import Stripe from 'stripe';
import type { Request } from 'express';
import { Notification } from '../notifications/notification.schema';
import { runAtomic } from '../common/transaction';
import { platformCurrencyCode, platformCurrencyLower } from '../common/currency';

@ApiTags('Policies & payments')
@Controller('payments')
export class PaymentsController {
  private readonly stripe?: Stripe;

  constructor(
    config: ConfigService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
  ) {
    const secret = config.get<string>('STRIPE_SECRET_KEY');
    if (secret) this.stripe = new Stripe(secret);
  }

  /**
   * Sandbox payments let the app be demoed without Stripe keys. They are never
   * available in production, where a missing Stripe key must surface as 503.
   */
  private get demoPaymentsEnabled(): boolean {
    const flag = process.env.DEMO_PAYMENTS?.trim().toLowerCase();
    if (flag !== undefined && flag !== '') return !['false', '0', 'off'].includes(flag) && !this.stripe;
    return !this.stripe && process.env.NODE_ENV !== 'production';
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async createPayment(
    @Body() input: { type?: string; bookingType?: string; bookingId: string },
    @CurrentUser() user: { userId: string },
  ) {
    const kind = (input.type ?? input.bookingType ?? '').toLowerCase();
    if (kind.startsWith('hotel')) return this.createHotelIntent(input.bookingId, user);
    return this.createFlightIntent(input.bookingId, user);
  }

  @Post('webhook')
  @HttpCode(200)
  async webhookAlias(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    return this.stripeWebhook(request, signature);
  }

  @Post('flight-intent/:bookingId')
  @UseGuards(JwtAuthGuard)
  async createFlightIntent(@Param('bookingId') bookingId: string, @CurrentUser() user: { userId: string }) {
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId, status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } });
    if (!booking) throw new BadRequestException('Booking is no longer available for payment');
    if (!booking.policiesAccepted) throw new BadRequestException('Accept the travel policies before paying');
    if (booking.passengers.length !== booking.seats + booking.passengers.filter((passenger) => passenger.type === 'infant').length) {
      throw new BadRequestException('Add all passenger details before paying');
    }

    const amountCents = Math.round(booking.total * 100);
    if (!this.stripe) {
      if (!this.demoPaymentsEnabled) throw new ServiceUnavailableException('Online payments are not configured');
      const demoId = `demo_pi_${randomBytes(8).toString('hex')}`;
      await this.payments.create({
        userId: user.userId, bookingModel: 'FlightBooking', bookingId: booking._id, stripePaymentId: demoId,
        amount: amountCents, currency: platformCurrencyLower(), status: 'Pending',
      });
      return { mode: 'demo', clientSecret: `demo_secret_${demoId}`, paymentId: demoId, amount: amountCents, currency: platformCurrencyLower() };
    }

    const intent = await this.stripe.paymentIntents.create({
      amount: amountCents, currency: platformCurrencyLower(),
      automatic_payment_methods: { enabled: true },
      metadata: { bookingId: booking.id, bookingType: 'flight' },
    });
    await this.payments.create({
      userId: user.userId, bookingModel: 'FlightBooking', bookingId: booking._id, stripePaymentId: intent.id,
      amount: intent.amount, currency: intent.currency, status: 'Pending',
    });
    return { mode: 'stripe', clientSecret: intent.client_secret, paymentId: intent.id };
  }

  @Get('flight-change-quote/:bookingId')
  @UseGuards(JwtAuthGuard)
  async flightChangeQuote(
    @Param('bookingId') bookingId: string,
    @Req() request: Request,
    @CurrentUser() user: { userId: string },
  ) {
    const query = request.query as { flightId?: string; cabin?: string };
    const quote = await this.getFlightChangeQuote(bookingId, query.flightId ?? '', query.cabin ?? '', user.userId);
    return quote;
  }

  @Post('flight-change-intent/:bookingId')
  @UseGuards(JwtAuthGuard)
  async createFlightChangeIntent(
    @Param('bookingId') bookingId: string,
    @Body() input: { flightId: string; cabin: string },
    @CurrentUser() user: { userId: string },
  ) {
    const quote = await this.getFlightChangeQuote(bookingId, input.flightId, input.cabin, user.userId);
    if (quote.priceDifference <= 0) throw new BadRequestException('No additional payment is due for this flight change');

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const held = await this.flights.updateOne(
      {
        _id: new Types.ObjectId(input.flightId),
        status: 'Scheduled',
        $expr: {
          $let: {
            vars: { cabin: { $arrayElemAt: [{ $filter: { input: '$cabins', as: 'item', cond: { $eq: ['$$item.category', input.cabin] } } }, 0] } },
            in: { $gte: [{ $subtract: ['$$cabin.seats', { $add: ['$$cabin.bookedSeats', '$$cabin.heldSeats'] }] }, quote.seats] },
          },
        },
      },
      { $inc: { 'cabins.$[cabin].heldSeats': quote.seats } },
      { arrayFilters: [{ 'cabin.category': input.cabin }] },
    );
    if (!held.modifiedCount) throw new BadRequestException('Those seats are no longer available');

    try {
      const amountCents = Math.round(quote.priceDifference * 100);
      const stripeIntent = this.stripe
        ? await this.stripe.paymentIntents.create({
            amount: amountCents,
            currency: platformCurrencyLower(),
            automatic_payment_methods: { enabled: true },
            metadata: { bookingId, bookingType: 'flight-change', newFlightId: input.flightId, cabin: input.cabin },
          })
        : null;
      if (!this.stripe && !this.demoPaymentsEnabled) throw new ServiceUnavailableException('Online payments are not configured');
      const paymentId = stripeIntent?.id ?? `demo_pi_${randomBytes(8).toString('hex')}`;
      await this.payments.create({
        userId: user.userId,
        bookingModel: 'FlightBooking',
        bookingId: new Types.ObjectId(bookingId),
        stripePaymentId: paymentId,
        amount: amountCents,
        currency: stripeIntent?.currency ?? platformCurrencyLower(),
        status: 'Pending',
        changeFlightId: new Types.ObjectId(input.flightId),
        changeCabin: input.cabin,
        changePreviousFlightId: new Types.ObjectId(quote.previousFlightId),
        changePreviousCabin: quote.previousCabin,
        changeNewTotal: quote.newTotal,
        changeSeats: quote.seats,
        changeHoldExpiresAt: expiresAt,
      });
      return {
        mode: stripeIntent ? 'stripe' : 'demo',
        clientSecret: stripeIntent?.client_secret ?? `demo_secret_${paymentId}`,
        paymentId,
        amount: amountCents,
        currency: stripeIntent?.currency ?? platformCurrencyLower(),
        quote,
      };
    } catch (error) {
      await this.flights.updateOne(
        { _id: new Types.ObjectId(input.flightId) },
        { $inc: { 'cabins.$[cabin].heldSeats': -quote.seats } },
        { arrayFilters: [{ 'cabin.category': input.cabin, 'cabin.heldSeats': { $gte: quote.seats } }] },
      );
      throw error;
    }
  }

  @Post('hotel-intent/:bookingId')
  @UseGuards(JwtAuthGuard)
  async createHotelIntent(@Param('bookingId') bookingId: string, @CurrentUser() user: { userId: string }) {
    const booking = await this.hotelBookings.findOne({ _id: bookingId, userId: user.userId, status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } });
    if (!booking) throw new BadRequestException('Reservation is no longer available for payment');
    if (!booking.policiesAccepted) throw new BadRequestException('Accept the hotel policies before paying');

    const amountCents = Math.round(booking.total * 100);
    if (!this.stripe) {
      if (!this.demoPaymentsEnabled) throw new ServiceUnavailableException('Online payments are not configured');
      const demoId = `demo_pi_${randomBytes(8).toString('hex')}`;
      await this.payments.create({
        userId: user.userId, bookingModel: 'HotelBooking', bookingId: booking._id,
        stripePaymentId: demoId, amount: amountCents, currency: platformCurrencyLower(), status: 'Pending',
      });
      return { mode: 'demo', clientSecret: `demo_secret_${demoId}`, paymentId: demoId, amount: amountCents, currency: platformCurrencyLower() };
    }

    const intent = await this.stripe.paymentIntents.create({
      amount: amountCents, currency: platformCurrencyLower(),
      automatic_payment_methods: { enabled: true },
      metadata: { bookingId: booking.id, bookingType: 'hotel' },
    });
    await this.payments.create({
      userId: user.userId, bookingModel: 'HotelBooking', bookingId: booking._id,
      stripePaymentId: intent.id, amount: intent.amount, currency: intent.currency, status: 'Pending',
    });
    return { mode: 'stripe', clientSecret: intent.client_secret, paymentId: intent.id };
  }

  @Post('stripe-webhook')
  @HttpCode(200)
  async stripeWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    if (!this.stripe) throw new ServiceUnavailableException('Online payments are not configured');
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret || !signature || !request.rawBody) throw new UnauthorizedException('Invalid payment notification');
    let event: Stripe.Event;
    try { event = this.stripe.webhooks.constructEvent(request.rawBody, signature, webhookSecret); }
    catch { throw new UnauthorizedException('Invalid payment notification'); }

    if (event.type === 'payment_intent.succeeded' || event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object as Stripe.PaymentIntent;
      const payment = await this.payments.findOne({ stripePaymentId: intent.id });
      if (!payment) return { received: true };
      payment.status = event.type === 'payment_intent.succeeded' ? 'Succeeded' : 'Failed';
      await payment.save();
      if (payment.changeFlightId && event.type === 'payment_intent.payment_failed') {
        await this.releaseFlightChangeHold(payment);
      } else if (event.type === 'payment_intent.succeeded' && payment.changeFlightId) {
        await this.completeFlightChange(payment);
      } else if (event.type === 'payment_intent.succeeded') {
        if (payment.bookingModel === 'HotelBooking') await this.confirmHotelBooking(String(payment.bookingId));
        else await this.confirmFlightBooking(String(payment.bookingId));
      }
    }
    if (event.type === 'charge.refunded') {
      const charge = event.data.object as Stripe.Charge;
      const paymentIntentId = typeof charge.payment_intent === 'string'
        ? charge.payment_intent : charge.payment_intent?.id;
      if (paymentIntentId) {
        await this.payments.updateOne({ stripePaymentId: paymentIntentId }, {
          $set: { status: 'Refunded', refundStatus: 'Refunded' },
        });
      }
    }
    return { received: true };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get payment status (PAY-01)',
    description: 'Accepts either the Stripe payment id returned by the intent endpoints or the internal payment id.',
  })
  @ApiParam({ name: 'id', example: 'pay_123456789' })
  @UseGuards(JwtAuthGuard)
  async payment(@Param('id') id: string, @CurrentUser() user: { userId: string; role: string }) {
    const filter = Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { stripePaymentId: id }] } : { stripePaymentId: id };
    const payment = await this.payments.findOne(filter).lean();
    if (!payment) throw new NotFoundException('Payment not found');
    if (String(payment.userId) !== user.userId && user.role !== 'admin') {
      throw new ForbiddenException('This payment belongs to another account');
    }
    return {
      id: String((payment as unknown as { _id: unknown })._id),
      paymentId: payment.stripePaymentId,
      bookingModel: payment.bookingModel,
      bookingId: String(payment.bookingId),
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      refundStatus: payment.refundStatus ?? 'Not applicable',
      refundId: payment.stripeRefundId ?? null,
      createdAt: (payment as unknown as { createdAt: Date }).createdAt,
      flightChange: payment.changeFlightId
        ? {
            newFlightId: String(payment.changeFlightId),
            cabin: payment.changeCabin,
            newTotal: payment.changeNewTotal,
          }
        : null,
    };
  }

  @Post(':id/demo-confirm')
  @ApiOperation({
    summary: 'Complete a sandbox/demo test-card payment when Stripe keys are not configured',
  })
  @UseGuards(JwtAuthGuard)
  async demoConfirm(
    @Param('id') id: string,
    @Body() input: { outcome?: 'succeed' | 'fail' },
    @CurrentUser() user: { userId: string },
  ) {
    if (!this.demoPaymentsEnabled) throw new ServiceUnavailableException('Demo payments are disabled');
    const filter = Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { stripePaymentId: id }] } : { stripePaymentId: id };
    const payment = await this.payments.findOne(filter);
    if (!payment || String(payment.userId) !== user.userId) throw new NotFoundException('Payment not found');
    if (!payment.stripePaymentId.startsWith('demo_')) {
      throw new BadRequestException('Only sandbox payments can use demo confirmation');
    }
    if (payment.status === 'Succeeded') {
      return { paymentId: payment.stripePaymentId, status: payment.status, bookingId: String(payment.bookingId) };
    }
    if (input?.outcome === 'fail') {
      payment.status = 'Failed';
      await payment.save();
      if (payment.changeFlightId) await this.releaseFlightChangeHold(payment);
      return { paymentId: payment.stripePaymentId, status: 'Failed', bookingId: String(payment.bookingId) };
    }

    payment.status = 'Succeeded';
    await payment.save();
    if (payment.changeFlightId) await this.completeFlightChange(payment);
    else if (payment.bookingModel === 'HotelBooking') await this.confirmHotelBooking(String(payment.bookingId));
    else await this.confirmFlightBooking(String(payment.bookingId));

    return { paymentId: payment.stripePaymentId, status: 'Succeeded', bookingId: String(payment.bookingId) };
  }

  @Post(':id/retry')
  @ApiOperation({
    summary: 'Retry a failed flight or hotel payment (PAY-01)',
    description: 'Creates a fresh Stripe test-mode PaymentIntent for the same booking and records it as a new payment attempt.',
  })
  @ApiParam({ name: 'id', example: 'pay_123456789' })
  @UseGuards(JwtAuthGuard)
  async retry(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const filter = Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { stripePaymentId: id }] } : { stripePaymentId: id };
    const previous = await this.payments.findOne(filter);
    if (!previous || String(previous.userId) !== user.userId) throw new NotFoundException('Payment not found');
    if (previous.changeFlightId) throw new BadRequestException('Search for the flight change again to create a fresh seat hold and payment');
    if (!['Failed', 'Pending'].includes(previous.status)) {
      throw new BadRequestException('Only failed or pending payments can be retried');
    }
    const model = previous.bookingModel;
    const booking = model === 'FlightBooking'
      ? await this.bookings.findOne({ _id: previous.bookingId, userId: user.userId, status: 'Pending Payment' })
      : await this.hotelBookings.findOne({ _id: previous.bookingId, userId: user.userId, status: 'Pending Payment' });
    if (!booking) throw new BadRequestException('The booking is no longer awaiting payment');

    const amountCents = Math.round(booking.total * 100);
    if (!this.stripe) {
      if (!this.demoPaymentsEnabled) throw new ServiceUnavailableException('Online payments are not configured');
      const demoId = `demo_pi_${randomBytes(8).toString('hex')}`;
      previous.status = 'Failed';
      await previous.save();
      await this.payments.create({
        userId: user.userId, bookingModel: model, bookingId: booking._id,
        stripePaymentId: demoId, amount: amountCents, currency: platformCurrencyLower(), status: 'Pending',
      });
      return { mode: 'demo', clientSecret: `demo_secret_${demoId}`, paymentId: demoId, retryOf: previous.stripePaymentId };
    }

    const intent = await this.stripe.paymentIntents.create({
      amount: amountCents, currency: platformCurrencyLower(),
      automatic_payment_methods: { enabled: true },
      metadata: { bookingId: booking.id, bookingType: model === 'FlightBooking' ? 'flight' : 'hotel', retryOf: previous.stripePaymentId },
    });
    previous.status = 'Failed';
    await previous.save();
    await this.payments.create({
      userId: user.userId, bookingModel: model, bookingId: booking._id,
      stripePaymentId: intent.id, amount: intent.amount, currency: intent.currency, status: 'Pending',
    });
    return { mode: 'stripe', clientSecret: intent.client_secret, paymentId: intent.id, retryOf: previous.stripePaymentId };
  }

  private async getFlightChangeQuote(bookingId: string, flightId: string, cabin: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId) || !Types.ObjectId.isValid(flightId) || !cabin) {
      throw new BadRequestException('Choose a valid booking, flight and cabin');
    }
    const booking = await this.bookings.findOne({ _id: bookingId, userId, status: 'Confirmed' }).populate('flightId');
    if (!booking) throw new NotFoundException('Confirmed flight booking not found');
    const oldFlight = booking.flightId as unknown as Flight & { _id: Types.ObjectId };
    const newFlight = await this.flights.findOne({ _id: flightId, status: 'Scheduled' });
    if (!oldFlight?._id || !newFlight) throw new NotFoundException('Flight not found');
    if (oldFlight.departureAt <= new Date() || newFlight.departureAt <= new Date()) {
      throw new BadRequestException('A flight cannot be changed after departure');
    }
    if (String(oldFlight._id) === flightId) throw new BadRequestException('Choose a different flight');
    if (newFlight.departureAirport !== oldFlight.departureAirport || newFlight.arrivalAirport !== oldFlight.arrivalAirport) {
      throw new BadRequestException('The new flight must serve the same route');
    }
    const newCabin = newFlight.cabins.find((item) => item.category === cabin);
    if (!newCabin) throw new BadRequestException('The selected cabin is not available on the new flight');
    if (newCabin.seats - newCabin.bookedSeats - newCabin.heldSeats < booking.seats) {
      throw new BadRequestException('Not enough seats left in that cabin');
    }

    const passengers = booking.passengers ?? [];
    const fareTotal = passengers.length
      ? passengers.reduce((sum, passenger) => sum + newCabin.price * (passenger.type === 'infant' ? 0.1 : 1), 0)
      : newCabin.price * booking.seats;
    const baggageTotal = passengers.reduce(
      (sum, passenger) => sum + (passenger.extraBags ?? 0) * newFlight.extraBagPrice,
      0,
    );
    const newTotal = Math.round((fareTotal + baggageTotal) * 100) / 100;
    return {
      bookingId,
      previousFlightId: String(oldFlight._id),
      previousFlight: oldFlight.flightNumber,
      previousCabin: booking.cabin,
      newFlightId: String(newFlight._id),
      newFlight: newFlight.flightNumber,
      cabin,
      seats: booking.seats,
      previousTotal: booking.total,
      newTotal,
      priceDifference: Math.round((newTotal - booking.total) * 100) / 100,
      currency: platformCurrencyCode(),
    };
  }

  private async completeFlightChange(payment: Payment & { _id: Types.ObjectId }) {
    if (!payment.changeFlightId || !payment.changePreviousFlightId || !payment.changeCabin || !payment.changeNewTotal) {
      throw new BadRequestException('Flight-change payment is missing its change details');
    }
    const booking = await this.bookings.findOne({ _id: payment.bookingId, userId: payment.userId, status: 'Confirmed' });
    if (!booking || String(booking.flightId) !== String(payment.changePreviousFlightId)) {
      await this.releaseFlightChangeHold(payment);
      throw new BadRequestException('This booking changed before payment completed');
    }
    if (!payment.changeHoldExpiresAt || payment.changeHoldExpiresAt <= new Date()) {
      await this.releaseFlightChangeHold(payment);
      throw new BadRequestException('The new flight hold expired; request the change again');
    }

    await runAtomic(this.connection, async (session) => {
      const released = await this.flights.updateOne(
        { _id: payment.changePreviousFlightId, 'cabins.category': payment.changePreviousCabin },
        { $inc: { 'cabins.$[cabin].bookedSeats': -booking.seats } },
        {
          session,
          arrayFilters: [
            { 'cabin.category': payment.changePreviousCabin, 'cabin.bookedSeats': { $gte: booking.seats } },
          ],
        },
      );
      if (!released.modifiedCount) throw new BadRequestException('Could not release the current flight seats');

      const acquired = await this.flights.updateOne(
        { _id: payment.changeFlightId, 'cabins.category': payment.changeCabin },
        { $inc: { 'cabins.$[cabin].heldSeats': -booking.seats, 'cabins.$[cabin].bookedSeats': booking.seats } },
        {
          session,
          arrayFilters: [
            {
              'cabin.category': payment.changeCabin,
              'cabin.heldSeats': { $gte: booking.seats },
            },
          ],
        },
      );
      if (!acquired.modifiedCount) throw new BadRequestException('Could not confirm the new flight seats');

      const updated = await this.bookings.updateOne(
        {
          _id: booking._id,
          status: 'Confirmed',
          flightId: payment.changePreviousFlightId,
        },
        {
          $set: {
            flightId: payment.changeFlightId,
            cabin: payment.changeCabin,
            total: payment.changeNewTotal,
            seatNumbers: [],
          },
        },
        { session },
      );
      if (!updated.modifiedCount) throw new BadRequestException('This booking changed before payment completed');
    });
    await this.notifications.create({
      userId: payment.userId,
      type: 'booking_updated',
      message: `Your flight booking ${booking.reference} was changed after the fare difference was paid.`,
      data: { bookingId: String(booking._id), flightId: String(payment.changeFlightId) },
    });
  }

  private async releaseFlightChangeHold(payment: Payment) {
    if (!payment.changeFlightId || !payment.changeCabin || !payment.changeSeats) return;
    await this.flights.updateOne(
      { _id: payment.changeFlightId },
      { $inc: { 'cabins.$[cabin].heldSeats': -payment.changeSeats } },
      {
        arrayFilters: [
          { 'cabin.category': payment.changeCabin, 'cabin.heldSeats': { $gte: payment.changeSeats } },
        ],
      },
    );
  }

  private async confirmFlightBooking(bookingId: string) {
    const savedBooking = await runAtomic(this.connection, async (session) => {
      const booking = await this.bookings.findOneAndUpdate(
        { _id: bookingId, status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
        { $set: { status: 'Confirmed' } }, { returnDocument: 'after', session },
      );
      if (!booking) return null;
      const legs = booking.segments?.length
        ? booking.segments
        : [{ flightId: booking.flightId, cabin: booking.cabin, seats: booking.seats }];
      for (const leg of legs) {
        const inventory = await this.flights.updateOne(
          { _id: leg.flightId },
          { $inc: { 'cabins.$[cabin].heldSeats': -leg.seats, 'cabins.$[cabin].bookedSeats': leg.seats } },
          { session, arrayFilters: [{ 'cabin.category': leg.cabin, 'cabin.heldSeats': { $gte: leg.seats } }] },
        );
        if (!inventory.modifiedCount) throw new BadRequestException('Could not confirm the reserved seats');
      }
      return booking;
    });
    if (savedBooking) await this.notifications.create({
      userId: savedBooking.userId, type: 'booking_confirmed',
      message: `Flight booking ${savedBooking.reference} is confirmed.`,
      data: { bookingId, reference: savedBooking.reference },
    });
    else {
      const current = await this.bookings.findById(bookingId).select('status');
      if (current?.status !== 'Confirmed') await this.paymentsServiceFallback(bookingId, 'FlightBooking');
    }
  }

  private async confirmHotelBooking(bookingId: string) {
    const booking = await this.hotelBookings.findOneAndUpdate(
      { _id: bookingId, status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
      { $set: { status: 'Confirmed' } }, { returnDocument: 'after' },
    );
    if (booking) await this.notifications.create({
      userId: booking.userId, type: 'booking_confirmed',
      message: `Hotel reservation ${booking.reference} is confirmed.`,
      data: { bookingId, reference: booking.reference },
    });
    else {
      const current = await this.hotelBookings.findById(bookingId).select('status');
      if (current?.status !== 'Confirmed') await this.paymentsServiceFallback(bookingId, 'HotelBooking');
    }
  }

  private async paymentsServiceFallback(bookingId: string, model: 'FlightBooking' | 'HotelBooking') {
    const payment = await this.payments.findOne({ bookingModel: model, bookingId, status: 'Succeeded' });
    if (!payment) return;
    if (!this.stripe) return;
    const refund = await this.stripe.refunds.create(
      { payment_intent: payment.stripePaymentId },
      { idempotencyKey: `${model.toLowerCase()}-${bookingId}-late-payment-refund` },
    );
    payment.refundStatus = refund.status === 'succeeded' ? 'Refunded' : 'Pending';
    payment.stripeRefundId = refund.id;
    await payment.save();
  }
}
