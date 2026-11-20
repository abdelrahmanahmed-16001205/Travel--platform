import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/flight-booking.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { Flight, FlightSchema } from '../flights/flight.schema';
import { Post, PostSchema } from '../posts/post.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/itinerary.schema';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [forwardRef(() => UsersModule), MailModule, MongooseModule.forFeature([
    { name: User.name, schema: UserSchema },
    { name: FlightBooking.name, schema: FlightBookingSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Flight.name, schema: FlightSchema },
    { name: Post.name, schema: PostSchema },
    { name: Itinerary.name, schema: ItinerarySchema },
  ])],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
