import { Controller, Get, NotFoundException, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Notification } from './notification.schema';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(@InjectModel(Notification.name) private readonly notifications: Model<Notification>) {}

  @Get()
  async list(@CurrentUser() user: { userId: string }, @Query('page') page = '1') {
    const pageNo = Math.max(1, Number(page) || 1);
    const [items, unreadCount, total] = await Promise.all([
      this.notifications.find({ userId: user.userId }).sort({ createdAt: -1 }).skip((pageNo - 1) * 10).limit(10).lean(),
      this.notifications.countDocuments({ userId: user.userId, read: false }),
      this.notifications.countDocuments({ userId: user.userId }),
    ]);
    return { items, unreadCount, total, page: pageNo, pageSize: 10 };
  }

  @Patch(':id/read')
  async markRead(@Param('id') id: string, @CurrentUser() user: { userId: string }) {
    const notification = await this.notifications.findOneAndUpdate(
      { _id: id, userId: user.userId }, { read: true }, { returnDocument: 'after' },
    );
    if (!notification) throw new NotFoundException('Notification not found');
    return notification;
  }

  @Patch('read-all')
  async markAllRead(@CurrentUser() user: { userId: string }) {
    const result = await this.notifications.updateMany({ userId: user.userId, read: false }, { read: true });
    return { updated: result.modifiedCount };
  }
}
