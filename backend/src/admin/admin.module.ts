import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema';
import { AdminController } from './admin.controller';
import { Airline, AirlineSchema } from '../airlines/airline.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { AuditLog, AuditLogSchema } from './audit-log.schema';
import { AdminProvidersController } from './admin-providers.controller';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { Notification, NotificationSchema } from '../notifications/notification.schema';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { Review, ReviewSchema } from '../reviews/review.schema';
import { Post, PostSchema } from '../posts/post.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/itinerary.schema';
import { Favourite, FavouriteSchema } from '../favourites/favourite.schema';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminOperationsController } from './admin-operations.controller';
import { AdminUsersController } from './admin-users.controller';

@Module({
  imports: [MongooseModule.forFeature([
    { name: User.name, schema: UserSchema },
    { name: Airline.name, schema: AirlineSchema },
    { name: Hotel.name, schema: HotelSchema },
    { name: AuditLog.name, schema: AuditLogSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Notification.name, schema: NotificationSchema },
    { name: Review.name, schema: ReviewSchema },
    { name: Post.name, schema: PostSchema },
    { name: Itinerary.name, schema: ItinerarySchema },
    { name: Favourite.name, schema: FavouriteSchema },
  ])],
  controllers: [AdminController, AdminProvidersController, AdminUsersController, AdminAnalyticsController, AdminOperationsController],
  providers: [AdminBootstrapService],
})
export class AdminModule {}
