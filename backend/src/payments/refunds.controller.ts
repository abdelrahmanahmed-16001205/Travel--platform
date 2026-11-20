import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Payment } from './payment.schema';

@ApiTags('Policies & payments')
@Controller('refunds')
@UseGuards(JwtAuthGuard)
export class RefundsController {
  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
  ) {}

  @Get(':id')
  @ApiOperation({
    summary: 'Get refund status (PAY-03)',
    description: 'Accepts the Stripe refund id (`re_...`), the Stripe payment id, or the internal payment id.',
  })
  @ApiParam({ name: 'id', example: 're_123456789' })
  async refund(@Param('id') id: string, @CurrentUser() user: { userId: string; role: string }) {
    const filter = Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { stripePaymentId: id }, { stripeRefundId: id }] }
      : { $or: [{ stripePaymentId: id }, { stripeRefundId: id }] };
    const payment = await this.payments.findOne(filter).lean();
    if (!payment || (!payment.stripeRefundId && payment.refundStatus !== 'Refunded')) {
      throw new NotFoundException('Refund not found');
    }
    if (String(payment.userId) !== user.userId && user.role !== 'admin') {
      throw new ForbiddenException('This refund belongs to another account');
    }
    const booking = payment.bookingModel === 'FlightBooking'
      ? await this.flightBookings.findById(payment.bookingId).select('reference').lean()
      : await this.hotelBookings.findById(payment.bookingId).select('reference').lean();
    return {
      refundId: payment.stripeRefundId ?? null,
      paymentId: payment.stripePaymentId,
      bookingType: payment.bookingModel === 'FlightBooking' ? 'flight' : 'hotel',
      bookingId: String(payment.bookingId),
      bookingReference: booking?.reference ?? null,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.refundStatus ?? payment.status,
      paymentStatus: payment.status,
    };
  }
}
