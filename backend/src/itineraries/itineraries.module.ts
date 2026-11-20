import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { Itinerary, ItinerarySchema } from './itinerary.schema';
import { ItinerariesController } from './itineraries.controller';
import { ActivitiesController } from './activities.controller';
import { BudgetsController } from './budgets.controller';
import { TransportCostsController } from './transport-costs.controller';
import { ReferenceDataModule } from '../reference-data/reference-data/reference-data.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: Hotel.name, schema: HotelSchema },
    ]),
    ReferenceDataModule,
    ExchangeRatesModule,
  ],
  controllers: [ItinerariesController, ActivitiesController, BudgetsController, TransportCostsController],
})
export class ItinerariesModule {}
