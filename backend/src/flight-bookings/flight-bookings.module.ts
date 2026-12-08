import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { MailModule } from '../mail/mail.module';
import { Notification, NotificationSchema } from '../notifications/notification.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBooking, FlightBookingSchema } from './flight-booking.schema';
import { FlightBookingsService } from './flight-bookings.service';
import { PaymentsModule } from '../payments/payments.module';
import { Payment, PaymentSchema } from '../payments/payment.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Flight.name, schema: FlightSchema },
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: Notification.name, schema: NotificationSchema },
    { name: User.name, schema: UserSchema },
    { name: Payment.name, schema: PaymentSchema },
  ]), PaymentsModule, MailModule],
  controllers: [FlightBookingsController],
  providers: [FlightBookingsService],
})
export class FlightBookingsModule {}
