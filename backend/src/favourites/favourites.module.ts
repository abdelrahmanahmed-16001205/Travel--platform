import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/itinerary.schema';
import { Favourite, FavouriteSchema } from './favourite.schema';
import { FavouritesController } from './favourites.controller';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Favourite.name, schema: FavouriteSchema },
    { name: Hotel.name, schema: HotelSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: Itinerary.name, schema: ItinerarySchema },
  ])],
  controllers: [FavouritesController],
})
export class FavouritesModule {}
