import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Airline, AirlineSchema } from '../airlines/airline.schema';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { BookingsController } from './bookings.controller';

@Module({
  imports: [MongooseModule.forFeature([
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: Hotel.name, schema: HotelSchema },
    { name: Airline.name, schema: AirlineSchema },
  ])],
  controllers: [BookingsController],
})
export class BookingsModule {}
