import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/hotel-booking.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { MailModule } from '../mail/mail.module';
import { Notification, NotificationSchema } from '../notifications/notification.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { Review, ReviewSchema } from './review.schema';
import { ReviewsController } from './reviews.controller';

@Module({
  imports: [
    MailModule,
    MongooseModule.forFeature([
      { name: Review.name, schema: ReviewSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
      { name: Hotel.name, schema: HotelSchema },
      { name: User.name, schema: UserSchema },
      { name: Notification.name, schema: NotificationSchema },
    ]),
  ],
  controllers: [ReviewsController],
})
export class ReviewsModule {}
