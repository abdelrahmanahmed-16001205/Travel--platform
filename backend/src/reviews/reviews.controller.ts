import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { MailService } from '../mail/mail.service';
import { Notification } from '../notifications/notification.schema';
import { User } from '../users/schemas/user.schema';
import { Review } from './review.schema';

class ReviewInput {
  @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(1000) body?: string;
}

class ReplyInput {
  @IsString() @MinLength(1) @MaxLength(1000) body: string;
}

@Controller('reviews')
export class ReviewsController {
  constructor(
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    @InjectModel(HotelBooking.name) private readonly bookings: Model<HotelBooking>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    private readonly mail: MailService,
  ) {}

  @Get('hotel/:hotelId')
  @UseGuards(OptionalJwtAuthGuard)
  async listForHotel(
    @Param('hotelId') hotelId: string,
    @Query('page') page = '1',
    @CurrentUser() user?: { userId: string; role?: string },
  ) {
    if (!Types.ObjectId.isValid(hotelId)) throw new BadRequestException('Enter a valid hotel id');
    const pageNo = Math.max(1, Number(page) || 1);
    const filter: Record<string, unknown> = user?.role === 'admin'
      ? { hotelId }
      : user?.userId
        ? { hotelId, $or: [{ hidden: false }, { userId: new Types.ObjectId(user.userId) }] }
        : { hotelId, hidden: false };
    const [items, total] = await Promise.all([
      this.reviews.find(filter).populate('userId', 'name status').sort({ createdAt: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.reviews.countDocuments(filter),
    ]);
    const decorated = items.map((item) => {
      const person = item.userId as unknown as { name?: string; status?: string } | string | null;
      if (!person || typeof person !== 'object') return item;
      return {
        ...item,
        userId: {
          ...person,
          name: person.status === 'deactivated' ? 'Deleted user' : (person.name ?? 'Traveler'),
        },
      };
    });
    const hotel = await this.hotels.findById(hotelId).select('averageRating ratingCount');
    return { items: decorated, page: pageNo, pageSize: 10, total, averageRating: hotel?.averageRating ?? 0, ratingCount: hotel?.ratingCount ?? 0 };
  }

  @Post('booking/:bookingId')
  @UseGuards(JwtAuthGuard)
  async create(
    @Param('bookingId') bookingId: string,
    @CurrentUser() user: { userId: string },
    @Body() input: ReviewInput,
  ) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid reservation id');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: user.userId, status: 'Completed' });
    if (!booking) throw new BadRequestException('A review is available after your stay is complete');
    if (await this.reviews.exists({ bookingId })) throw new ConflictException('You have already reviewed this reservation');
    const review = await this.reviews.create({ ...input, body: input.body?.trim() ?? '', bookingId, hotelId: booking.hotelId, userId: user.userId });
    await this.refreshRating(String(booking.hotelId));
    return review;
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async edit(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body() input: ReviewInput) {
    const review = await this.reviews.findOneAndUpdate({ _id: id, userId: user.userId }, input, { returnDocument: 'after', runValidators: true });
    if (!review) throw new NotFoundException('Review not found');
    await this.refreshRating(String(review.hotelId));
    return review;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async remove(@Param('id') id: string, @CurrentUser() user: { userId: string }, @Body('confirm') confirm: boolean) {
    if (confirm !== true) throw new BadRequestException('Confirm the review deletion to continue');
    const review = await this.reviews.findOneAndDelete({ _id: id, userId: user.userId });
    if (!review) throw new NotFoundException('Review not found');
    await this.refreshRating(String(review.hotelId));
    return { message: 'Review deleted' };
  }

  @Post(':id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  async reply(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; role: string },
    @Body() input: ReplyInput,
  ) {
    const review = await this.ownedReview(id, user);
    if (review.reply) throw new ConflictException('This review already has a reply');
    review.reply = { body: input.body.trim(), repliedBy: new Types.ObjectId(user.userId), repliedAt: new Date(), editedAt: new Date() };
    await review.save();
    await this.afterReply(review, input.body.trim(), user.userId);
    return review.reply;
  }

  @Patch(':id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  async editReply(@Param('id') id: string, @CurrentUser() user: { userId: string; role: string }, @Body() input: ReplyInput) {
    const review = await this.ownedReview(id, user);
    if (!review.reply) throw new NotFoundException('This review has no reply yet');
    review.reply.body = input.body.trim();
    review.reply.editedAt = new Date();
    await review.save();
    return review.reply;
  }

  @Delete(':id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  async removeReply(
    @Param('id') id: string,
    @CurrentUser() user: { userId: string; role: string },
    @Body('confirm') confirm: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('Confirm the reply deletion to continue');
    const review = await this.ownedReview(id, user);
    if (!review.reply) throw new NotFoundException('This review has no reply yet');
    review.reply = undefined;
    await review.save();
    return { message: 'Reply deleted' };
  }

  private async ownedReview(id: string, user: { userId: string; role: string }) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid review id');
    const review = await this.reviews.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (user.role !== Role.ADMIN) {
      const hotel = await this.hotels.findOne({ _id: review.hotelId, moderatorId: user.userId }).select('name');
      if (!hotel) throw new ForbiddenException('You can only reply to reviews of your own hotel');
    }
    return review;
  }

  private async afterReply(review: Review & { _id: Types.ObjectId }, body: string, moderatorId: string) {
    const [hotel, reviewer] = await Promise.all([
      this.hotels.findById(review.hotelId).select('name').lean(),
      this.users.findById(review.userId).select('name email').lean(),
    ]);
    const hotelName = hotel?.name ?? 'The hotel';
    await this.notifications.create({
      userId: review.userId,
      type: 'review_reply',
      message: `${hotelName} replied to your review.`,
      data: { reviewId: String(review._id), hotelId: String(review.hotelId), moderatorId },
    });
    if (reviewer?.email) {
      await this.mail.send({
        to: reviewer.email,
        subject: `${hotelName} replied to your review`,
        body: [
          `Hello ${reviewer.name ?? 'traveller'},`,
          '',
          `${hotelName} responded to the review you left:`,
          '',
          body,
          '',
          'You can see the reply in the hotel page reviews.',
        ].join('\n'),
        purpose: 'review-reply',
      });
    }
  }

  private async refreshRating(hotelId: string) {
    const [summary] = await this.reviews.aggregate([
      { $match: { hotelId: new Types.ObjectId(hotelId), hidden: false } },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await this.hotels.updateOne({ _id: hotelId }, {
      $set: { averageRating: summary?.average ?? 0, ratingCount: summary?.count ?? 0 },
    });
  }
}
