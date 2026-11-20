import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Post, PostSchema } from '../posts/post.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/itinerary.schema';
import { Hotel, HotelSchema } from '../hotels/hotels/hotel.schema';
import { Review, ReviewSchema } from '../reviews/review.schema';
import { Report, ReportSchema } from './report.schema';
import { ReportsController } from './reports.controller';
import { AdminReportsController } from './admin-reports.controller';
import { AuditLog, AuditLogSchema } from '../admin/audit-log.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Report.name, schema: ReportSchema },
    { name: Post.name, schema: PostSchema },
    { name: Itinerary.name, schema: ItinerarySchema },
    { name: Hotel.name, schema: HotelSchema },
    { name: Review.name, schema: ReviewSchema },
    { name: AuditLog.name, schema: AuditLogSchema },
  ])],
  controllers: [ReportsController, AdminReportsController],
})
export class ReportsModule {}
