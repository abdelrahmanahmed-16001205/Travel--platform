import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Connection, Model, Types } from 'mongoose';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { isRoomAvailableForStay } from '../hotels/hotels/room-availability';
import { HotelBooking } from './hotel-booking.schema';
import { HoldHotelDto } from './dto/hold-hotel.dto';
import { Review } from '../reviews/review.schema';
import { Role } from '../common/enums/role.enum';
import { PaymentsService } from '../payments/payments.service';
import { runAtomic } from '../common/transaction';

@Injectable()
export class HotelBookingsService {
  private readonly logger = new Logger(HotelBookingsService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(HotelBooking.name) private readonly bookings: Model<HotelBooking>,
    private readonly payments: PaymentsService,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
  ) {}

  async hold(userId: string, input: HoldHotelDto) {
    if (!input.policiesAccepted) throw new BadRequestException('Accept the hotel policies before continuing');
    if (!input.rooms?.length) throw new BadRequestException('Select at least one room');
    const checkIn = this.asUtcDate(input.checkIn);
    const checkOut = this.asUtcDate(input.checkOut);
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    if (checkIn < today || checkOut <= checkIn) throw new BadRequestException('Choose valid check-in and check-out dates');

    return runAtomic(this.connection, async (session) => {
      // A small write on the hotel document serializes overlapping holds for that hotel.
      await this.hotels.updateOne({ _id: input.hotelId, active: true }, { $inc: { reservationVersion: 1 } }, { session });
      const hotel = await this.hotels.findOne({ _id: input.hotelId, active: true }).session(session ?? null);
      if (!hotel) throw new NotFoundException('Hotel not found');

      const chosenRooms = input.rooms.map((request) => {
        const room = hotel.rooms.find((item) => String((item as typeof item & { _id: Types.ObjectId })._id) === request.roomId && item.active);
        if (!room) throw new BadRequestException('One of the selected rooms is no longer available');
        const guestCount = request.adults + (request.children ?? 0);
        if (guestCount > room.maxOccupancy) throw new BadRequestException(`${room.roomName} does not fit that many guests`);
        return {
          roomId: new Types.ObjectId(request.roomId), roomName: room.roomName,
          maxOccupancy: room.maxOccupancy, adults: request.adults,
          children: request.children ?? 0, pricePerNight: room.pricePerNight,
        };
      });
      if (!chosenRooms.some((room) => room.adults > 0)) throw new BadRequestException('At least one adult is required');
      const selectedIds = chosenRooms.map((room) => room.roomId);
      if (new Set(selectedIds.map(String)).size !== selectedIds.length) throw new BadRequestException('Choose each room only once');
      const unavailable = chosenRooms.some((chosen) => {
        const room = hotel.rooms.find(
          (item) => String((item as typeof item & { _id: Types.ObjectId })._id) === String(chosen.roomId),
        );
        return !room || !isRoomAvailableForStay(room, checkIn, checkOut);
      });
      if (unavailable) throw new BadRequestException('A selected room is not available for those dates');

      const conflict = await this.bookings.exists({
        hotelId: hotel._id,
        'rooms.roomId': { $in: selectedIds },
        checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn },
        $or: [
          { status: 'Confirmed' },
          { status: 'Pending Payment', holdExpiresAt: { $gt: new Date() } },
        ],
      }).session(session ?? null);
      if (conflict) throw new BadRequestException('A selected room is no longer available for those dates');

      const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
      const total = chosenRooms.reduce((sum, room) => sum + room.pricePerNight * nights, 0);
      const [reservation] = await this.bookings.create([{
        reference: `HT-${randomBytes(5).toString('hex').toUpperCase()}`,
        userId: new Types.ObjectId(userId), hotelId: hotel._id,
        rooms: chosenRooms, checkIn, checkOut, total,
        status: 'Pending Payment', holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        policiesAccepted: true, policiesAcceptedAt: new Date(),
      }], { session });
      return reservation;
    });
  }

  async list(userId: string, page = '1', limit = '10') {
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const [items, total] = await Promise.all([
      this.bookings.find({ userId }).populate('hotelId', 'name city country checkInTime checkOutTime')
        .sort({ createdAt: -1 }).skip((pageNo - 1) * pageSize).limit(pageSize).lean(),
      this.bookings.countDocuments({ userId }),
    ]);
    const withPayment = await Promise.all(items.map(async (booking) => ({
      ...booking,
      ...(await this.payments.bookingPaymentStatus('HotelBooking', String(booking._id))),
    })));
    return { items: withPayment, page: pageNo, pageSize, total };
  }

  async detail(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Enter a valid booking id');
    const booking = await this.bookings.findOne({ _id: id, userId })
      .populate('hotelId', 'name city country address checkInTime checkOutTime cancellationTiers').lean();
    if (!booking) throw new NotFoundException('Reservation not found');
    return {
      ...booking,
      ...(await this.payments.bookingPaymentStatus('HotelBooking', id)),
    };
  }

  async mine(userId: string) {
    const bookings = await this.bookings.find({ userId }).populate('hotelId', 'name city country checkInTime checkOutTime')
      .sort({ createdAt: -1 }).lean();
    const withPayment = await Promise.all(bookings.map(async (booking) => ({
      ...booking,
      ...(await this.payments.bookingPaymentStatus('HotelBooking', String(booking._id))),
    })));
    return {
      upcoming: withPayment.filter((booking) => ['Confirmed', 'Pending Payment'].includes(booking.status) && booking.checkIn > new Date()),
      past: withPayment.filter((booking) => booking.status === 'Completed' || booking.checkOut <= new Date()),
      cancelled: withPayment.filter((booking) => ['Cancelled', 'Expired'].includes(booking.status)),
    };
  }

  async createReview(userId: string, bookingId: string, rating: number, body?: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Enter a valid reservation id');
    const booking = await this.bookings.findOne({ _id: bookingId, userId, status: 'Completed' });
    if (!booking) throw new BadRequestException('A review is available after your stay is complete');
    if (await this.reviews.exists({ bookingId })) throw new ConflictException('You have already reviewed this reservation');
    const review = await this.reviews.create({ rating, body: body?.trim() ?? '', bookingId, hotelId: booking.hotelId, userId: new Types.ObjectId(userId) });
    const [summary] = await this.reviews.aggregate([
      { $match: { hotelId: booking.hotelId, hidden: false } },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await this.hotels.updateOne({ _id: booking.hotelId }, { $set: { averageRating: summary?.average ?? 0, ratingCount: summary?.count ?? 0 } });
    return review;
  }

  async cancel(userId: string, id: string, confirmed: boolean) {
    if (!confirmed) throw new BadRequestException('Confirm the cancellation to continue');
    const booking = await this.bookings.findOne({ _id: id, userId, status: 'Confirmed', checkIn: { $gt: new Date() } });
    if (!booking) throw new BadRequestException('Only your confirmed stays before check-in can be cancelled');
    const { refundAmount } = await this.cancellationQuote(userId, id);
    const refund = refundAmount > 0
      ? await this.payments.refundBooking('HotelBooking', booking.id, refundAmount)
      : { refundStatus: 'Not applicable' };
    const cancelled = await this.bookings.findOneAndUpdate(
      { _id: booking._id, status: 'Confirmed', checkIn: { $gt: new Date() } },
      { $set: { status: 'Cancelled' } }, { returnDocument: 'after' },
    );
    if (!cancelled) throw new BadRequestException('This reservation has already changed');
    return { booking: cancelled, refundAmount, refundStatus: refund.refundStatus };
  }

  async cancellationQuote(userId: string, id: string) {
    const booking = await this.bookings.findOne({ _id: id, userId, status: 'Confirmed', checkIn: { $gt: new Date() } });
    if (!booking) throw new BadRequestException('Only your confirmed stays before check-in can be cancelled');
    const hotel = await this.hotels.findById(booking.hotelId).select('cancellationTiers');
    const daysRemaining = Math.floor((booking.checkIn.getTime() - Date.now()) / 86_400_000);
    const tier = (hotel?.cancellationTiers ?? []).filter((item) => item.daysBefore <= daysRemaining)
      .sort((a, b) => b.daysBefore - a.daysBefore)[0];
    return { bookingId: booking.id, total: booking.total, refundPercent: tier?.refundPercent ?? 0,
      refundAmount: tier ? Math.round(booking.total * tier.refundPercent) / 100 : 0 };
  }

  async forHotel(hotelId: string, actor: { userId: string; role: Role; assignedProviderId?: string }, page: string) {
    const hotel = await this.hotels.findById(hotelId).select('moderatorId');
    if (!hotel) throw new NotFoundException('Hotel not found');
    if (actor.role === Role.HOTEL_MODERATOR && String(hotel.moderatorId) !== actor.userId) {
      throw new ForbiddenException('This hotel is not assigned to your account');
    }
    const pageNo = Math.max(1, Number(page) || 1);
    const [items, total] = await Promise.all([
      this.bookings.find({ hotelId }).populate('userId', 'name email').sort({ checkIn: -1 })
        .skip((pageNo - 1) * 10).limit(10).lean(),
      this.bookings.countDocuments({ hotelId }),
    ]);
    return { items, page: pageNo, pageSize: 10, total };
  }

  @Cron('*/30 * * * * *')
  async expireHolds() {
    const expired = await this.bookings.updateMany(
      { status: 'Pending Payment', holdExpiresAt: { $lte: new Date() } }, { $set: { status: 'Expired' } },
    );
    if (expired.modifiedCount) this.logger.log(`Expired ${expired.modifiedCount} hotel room hold(s)`);
  }

  @Cron('0 5 * * * *')
  async completePastStays() {
    await this.bookings.updateMany({ status: 'Confirmed', checkOut: { $lte: new Date() } }, { $set: { status: 'Completed' } });
  }

  private asUtcDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Dates must use YYYY-MM-DD');
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException('Enter a valid date');
    return result;
  }
}
