import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { HotelBooking, HotelBookingSchema } from './hotel-booking.schema';
import { Review, ReviewSchema } from '../reviews/review.schema';
import { HotelBookingsController } from './hotel-bookings.controller';
import { HotelBookingsService } from './hotel-bookings.service';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Hotel.name, schema: HotelSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Review.name, schema: ReviewSchema },
  ]), PaymentsModule],
  controllers: [HotelBookingsController],
  providers: [HotelBookingsService],
})
export class HotelBookingsModule {}
