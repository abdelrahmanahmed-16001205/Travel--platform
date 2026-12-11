import {
  BadRequestException, Body, Controller, Delete, Get, NotFoundException,
  Param, Patch, Query, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLog } from '../admin/audit-log.schema';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { Itinerary } from '../itineraries/itinerary.schema';
import { Post as BlogPost } from '../posts/post.schema';
import { Review } from '../reviews/review.schema';
import { Report } from './report.schema';

type Action = 'dismiss' | 'hide' | 'delete';

@ApiTags('Administration')
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminReportsController {
  constructor(
    @InjectModel(Report.name) private readonly reports: Model<Report>,
    @InjectModel(BlogPost.name) private readonly posts: Model<BlogPost>,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  @Get('admin/reports')
  @ApiOperation({ summary: 'Review reported content (GEN-09, GEN-10)' })
  @ApiQuery({ name: 'status', required: false, example: 'open', enum: ['open', 'dismissed', 'hidden', 'deleted', 'all'] })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  async list(
    @Query('status') status = 'open',
    @Query('page') page = '1',
  ) {
    const pageNo = Math.max(1, Number(page) || 1);
    const filter: Record<string, unknown> = status === 'all' ? {} : { status };
    const [items, total] = await Promise.all([
      this.reports.find(filter).populate('reporterId', 'name email')
        .sort({ createdAt: 1 }).skip((pageNo - 1) * 10).limit(10).lean(),
      this.reports.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }

  @Patch('admin/reports/:id')
  @ApiOperation({
    summary: 'Resolve a report by dismissing, hiding or deleting the content (GEN-10)',
    description: 'Every action writes an administrative audit record.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['dismiss', 'hide', 'delete'], example: 'hide' } },
      required: ['action'],
    },
  })
  @ApiParam({ name: 'id', example: '6afd8842c414c8a0d8d8107e' })
  async resolve(
    @Param('id') id: string,
    @Body('action') action: Action,
    @CurrentUser() admin: { userId: string },
  ) {
    if (!['dismiss', 'hide', 'delete'].includes(action)) throw new BadRequestException('Choose dismiss, hide, or delete');
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid report id');
    const report = await this.reports.findOne({ _id: id, status: 'open' });
    if (!report) throw new NotFoundException('Open report not found');
    if (action !== 'dismiss') await this.applyAction(report.contentType, report.contentId, action);
    report.status = action === 'dismiss' ? 'dismissed' : action === 'hide' ? 'hidden' : 'deleted';
    report.resolvedBy = new Types.ObjectId(admin.userId);
    report.resolution = action;
    await report.save();
    await this.auditLogs.create({
      adminId: admin.userId, action: `report_${action}`, entityType: report.contentType,
      entityId: report.contentId, details: { reportId: report.id },
    });
    return report;
  }

  @Patch('admin/content/:type/:id')
  @ApiOperation({ summary: 'Hide or delete any post, comment, review or itinerary directly (GEN-10)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['hide', 'delete'], example: 'hide' }, confirm: { type: 'boolean', example: true } },
      required: ['action'],
    },
  })
  async moderateContent(
    @Param('type') type: string,
    @Param('id') id: string,
    @Body() body: { action?: 'hide' | 'delete'; confirm?: boolean },
    @CurrentUser() admin: { userId: string },
  ) {
    const action = body?.action === 'hide' ? 'hide' : 'delete';
    if (body?.confirm !== true) throw new BadRequestException('Confirm the moderation action');
    if (!['post', 'comment', 'review', 'itinerary'].includes(type)) {
      throw new BadRequestException('Type must be post, comment, review or itinerary');
    }
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid content id');
    await this.applyAction(type, new Types.ObjectId(id), action);
    await this.auditLogs.create({
      adminId: admin.userId,
      action: action === 'hide' ? 'content_hide' : 'content_delete',
      entityType: type,
      entityId: new Types.ObjectId(id),
    });
    return { message: action === 'hide' ? 'Content hidden' : 'Content deleted', type, id, action };
  }

  @Delete('admin/content/:type/:id')
  @ApiOperation({ summary: 'Moderate a piece of content directly (GEN-10)' })
  @ApiBody({ schema: { type: 'object', properties: { confirm: { type: 'boolean', example: true } }, required: ['confirm'] } })
  async removeContent(
    @Param('type') type: string,
    @Param('id') id: string,
    @Body('confirm') confirm: boolean,
    @CurrentUser() admin: { userId: string },
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the moderation action');
    if (!['post', 'comment', 'review', 'itinerary'].includes(type)) {
      throw new BadRequestException('Type must be post, comment, review or itinerary');
    }
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid content id');
    await this.applyAction(type, new Types.ObjectId(id), 'delete');
    await this.auditLogs.create({ adminId: admin.userId, action: 'content_delete', entityType: type, entityId: new Types.ObjectId(id) });
    return { message: 'Content deleted', type, id };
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
