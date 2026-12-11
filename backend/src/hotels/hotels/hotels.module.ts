import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Hotel, HotelSchema } from './hotel.schema';
import { HotelsController } from './hotels.controller';
import { HotelSeedService } from './hotel-seed.service';
import { HotelBooking, HotelBookingSchema } from '../../hotel-bookings/hotel-booking.schema';
import { Review, ReviewSchema } from '../../reviews/review.schema';
import { ReferenceDataModule } from '../../reference-data/reference-data/reference-data.module';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Hotel.name, schema: HotelSchema },
    { name: HotelBooking.name, schema: HotelBookingSchema },
    { name: Review.name, schema: ReviewSchema },
  ]), ReferenceDataModule],
  controllers: [HotelsController],
  providers: [HotelSeedService],
  exports: [MongooseModule],
})
export class HotelsModule {}
