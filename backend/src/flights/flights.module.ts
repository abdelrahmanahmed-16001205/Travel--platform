import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Flight, FlightSchema } from './flight.schema';
import { FlightsController } from './flights.controller';
import { Airline, AirlineSchema } from '../airlines/airline.schema';
import { ReferenceDataModule } from '../reference-data/reference-data/reference-data.module';
import { FlightsService } from './flights.service';
import { FlightScheduleService } from './flight-schedule.service';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { Notification, NotificationSchema } from '../notifications/notification.schema';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Flight.name, schema: FlightSchema },
    { name: Airline.name, schema: AirlineSchema },
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: Notification.name, schema: NotificationSchema },
  ]), ReferenceDataModule, PaymentsModule],
  controllers: [FlightsController],
  providers: [FlightsService, FlightScheduleService],
  exports: [MongooseModule, FlightScheduleService],
})
export class FlightsModule {}
