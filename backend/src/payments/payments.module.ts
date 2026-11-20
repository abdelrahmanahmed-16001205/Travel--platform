import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { Payment, PaymentSchema } from './payment.schema';
import { PaymentsController } from './payments.controller';
import { RefundsController } from './refunds.controller';
import { PaymentsService } from './payments.service';
import { Notification, NotificationSchema } from '../notifications/notification.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Payment.name, schema: PaymentSchema },
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Notification.name, schema: NotificationSchema },
  ])],
  controllers: [PaymentsController, RefundsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
