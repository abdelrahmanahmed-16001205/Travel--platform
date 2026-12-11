import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import Stripe from 'stripe';
import { Cron } from '@nestjs/schedule';
import { Payment } from './payment.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly stripe?: Stripe;

  constructor(
    config: ConfigService,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
  ) {
    const secret = config.get<string>('STRIPE_SECRET_KEY');
    if (secret) this.stripe = new Stripe(secret);
  }

  async refundBooking(bookingModel: 'FlightBooking' | 'HotelBooking', bookingId: string, amount: number) {
    if (amount <= 0) return { refundStatus: 'Not applicable' };
    const payment = typeof this.payments?.findOne === 'function'
      ? await this.payments.findOne({ bookingModel, bookingId, status: 'Succeeded' })
      : null;

    if (!this.stripe) {
      if (process.env.NODE_ENV !== 'production' && payment?.stripePaymentId?.startsWith('demo_')) {
        if (Math.round(amount * 100) > payment.amount) {
          throw new BadRequestException('The refund amount exceeds the amount paid');
        }
        if (payment.refundStatus === 'Pending' || payment.refundStatus === 'Refunded') {
          return { refundStatus: payment.refundStatus, refundId: payment.stripeRefundId };
        }
        payment.refundStatus = 'Refunded';
        payment.stripeRefundId = `re_demo_${Date.now()}`;
        await payment.save();
        return { refundStatus: payment.refundStatus, refundId: payment.stripeRefundId };
      }
      throw new ServiceUnavailableException('Refund processing is not configured');
    }
    if (!payment) throw new ServiceUnavailableException('No successful payment was found for this booking');
    if (Math.round(amount * 100) > payment.amount) {
      throw new BadRequestException('The refund amount exceeds the amount paid');
    }
    if (payment.refundStatus === 'Pending' || payment.refundStatus === 'Refunded') {
      return { refundStatus: payment.refundStatus, refundId: payment.stripeRefundId };
    }

    const refund = await this.stripe.refunds.create(
      { payment_intent: payment.stripePaymentId, amount: Math.round(amount * 100) },
      { idempotencyKey: `${bookingModel.toLowerCase()}-${bookingId}-refund` },
    );
    payment.refundStatus = refund.status === 'succeeded' ? 'Refunded' : 'Pending';
    payment.stripeRefundId = refund.id;
    await payment.save();
    return { refundStatus: payment.refundStatus, refundId: refund.id };
  }

  async bookingPaymentStatus(bookingModel: 'FlightBooking' | 'HotelBooking', bookingId: string) {
    const payment = await this.payments.findOne({ bookingModel, bookingId })
      .select('stripePaymentId status refundStatus stripeRefundId').sort({ createdAt: -1 }).lean();
    return payment ? {
      paymentStatus: payment.status,
      paymentId: payment.stripePaymentId,
      refundStatus: payment.refundStatus ?? 'Not applicable',
      refundId: payment.stripeRefundId,
    } : { paymentStatus: 'Not paid', refundStatus: 'Not applicable' };
  }

  @Cron('*/30 * * * * *')
  async cancelExpiredIntents() {
    if (!this.stripe) return;
    const pendingPayments = await this.payments.find({ status: 'Pending' }).limit(100);
    for (const payment of pendingPayments) {
      const booking = payment.bookingModel === 'FlightBooking'
        ? await this.flightBookings.findById(payment.bookingId).select('status holdExpiresAt')
        : await this.hotelBookings.findById(payment.bookingId).select('status holdExpiresAt');
      if (!booking || booking.status !== 'Expired' && booking.holdExpiresAt > new Date()) continue;
      try {
        await this.stripe.paymentIntents.cancel(payment.stripePaymentId);
        payment.status = 'Failed';
        await payment.save();
      } catch (error) {
        this.logger.warn(`Could not cancel expired payment intent ${payment.stripePaymentId}: ${String(error)}`);
      }
    }
  }
}
