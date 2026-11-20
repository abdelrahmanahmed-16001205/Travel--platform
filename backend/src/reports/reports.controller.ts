import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsIn, IsMongoId, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Post as BlogPost } from '../posts/post.schema';
import { Review } from '../reviews/review.schema';
import { Itinerary } from '../itineraries/itinerary.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { Report } from './report.schema';
import { AuditLog } from '../admin/audit-log.schema';

class CreateReportDto {
  @ApiProperty({ example: 'post', enum: ['post', 'comment', 'review', 'itinerary'] })
  @IsIn(['post', 'comment', 'review', 'itinerary']) contentType: string;
  @ApiProperty({ example: '6afd09a06116dfa5f7f324c0' })
  @IsMongoId() contentId: string;
  @ApiProperty({ example: 'This post contains misleading travel information.' })
  @IsString() @MinLength(1) @MaxLength(500) reason: string;
}

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(
    @InjectModel(Report.name) private readonly reports: Model<Report>,
    @InjectModel(BlogPost.name) private readonly posts: Model<BlogPost>,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  @Post()
  async create(@CurrentUser() user: { userId: string }, @Body() input: CreateReportDto) {
    const id = new Types.ObjectId(input.contentId);
    const exists = input.contentType === 'post' || input.contentType === 'comment'
      ? await this.posts.exists(input.contentType === 'post' ? { _id: id } : { 'comments._id': id })
      : input.contentType === 'review'
        ? await this.reviews.exists({ _id: id })
        : await this.itineraries.exists({ _id: id });
    if (!exists) throw new NotFoundException('Content not found');
    if (await this.reports.exists({ reporterId: user.userId, contentType: input.contentType, contentId: id })) {
      throw new ConflictException('You have already reported this item');
    }
    return this.reports.create({ ...input, contentId: id, reporterId: user.userId, status: 'open' });
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async openReports(@Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const [items, total] = await Promise.all([
      this.reports.find({ status: 'open' }).populate('reporterId', 'name email')
        .sort({ createdAt: 1 }).skip((pageNo - 1) * 10).limit(10).lean(),
      this.reports.countDocuments({ status: 'open' }),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }

  @Post(':id/resolve')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async resolve(
    @Param('id') id: string,
    @CurrentUser() admin: { userId: string },
    @Body() input: { action: 'dismiss' | 'hide' | 'delete' },
  ) {
    if (!['dismiss', 'hide', 'delete'].includes(input.action)) throw new BadRequestException('Choose dismiss, hide, or delete');
    const report = await this.reports.findOne({ _id: id, status: 'open' });
    if (!report) throw new NotFoundException('Open report not found');

    if (input.action !== 'dismiss') await this.applyAction(report.contentType, report.contentId, input.action);
    report.status = input.action === 'dismiss' ? 'dismissed' : input.action === 'hide' ? 'hidden' : 'deleted';
    report.resolvedBy = new Types.ObjectId(admin.userId);
    report.resolution = input.action;
    await report.save();
    await this.auditLogs.create({ adminId: admin.userId, action: `report_${input.action}`, entityType: report.contentType,
      entityId: report.contentId, details: { reportId: report.id } });
    return report;
  }

  private async applyAction(type: string, contentId: Types.ObjectId, action: 'hide' | 'delete') {
    if (type === 'post') {
      const result = action === 'hide'
        ? await this.posts.updateOne({ _id: contentId }, { $set: { hidden: true } })
        : await this.posts.deleteOne({ _id: contentId });
      if (!('deletedCount' in result ? result.deletedCount : result.matchedCount)) throw new NotFoundException('Post not found');
    } else if (type === 'comment') {
      const result = action === 'hide'
        ? await this.posts.updateOne({ 'comments._id': contentId }, { $set: { 'comments.$.hidden': true } })
        : await this.posts.updateOne({ 'comments._id': contentId }, { $pull: { comments: { _id: contentId } } });
      if (!result.matchedCount) throw new NotFoundException('Comment not found');
    } else if (type === 'review') {
      const review = await this.reviews.findById(contentId).select('hotelId');
      if (!review) throw new NotFoundException('Review not found');
      const result = action === 'hide'
        ? await this.reviews.updateOne({ _id: contentId }, { $set: { hidden: true } })
        : await this.reviews.deleteOne({ _id: contentId });
      if (!('deletedCount' in result ? result.deletedCount : result.matchedCount)) throw new NotFoundException('Review not found');
      const [summary] = await this.reviews.aggregate([
        { $match: { hotelId: review.hotelId, hidden: false } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]);
      await this.hotels.updateOne({ _id: review.hotelId }, { $set: {
        averageRating: summary?.average ?? 0, ratingCount: summary?.count ?? 0,
      } });
    } else {
      const result = action === 'hide'
        ? await this.itineraries.updateOne({ _id: contentId }, { $set: { hidden: true } })
        : await this.itineraries.deleteOne({ _id: contentId });
      if (!('deletedCount' in result ? result.deletedCount : result.matchedCount)) throw new NotFoundException('Itinerary not found');
    }
  }
}
