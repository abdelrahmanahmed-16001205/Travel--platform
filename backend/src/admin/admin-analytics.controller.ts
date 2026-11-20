import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Favourite } from '../favourites/favourite.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Itinerary } from '../itineraries/itinerary.schema';
import { Post } from '../posts/post.schema';
import { Review } from '../reviews/review.schema';
import { User } from '../users/schemas/user.schema';

const REVENUE_STATUSES = ['Confirmed', 'Completed'];

function toMap(rows: { _id: string | null; count: number }[]): Record<string, number> {
  return Object.fromEntries(rows.map((row) => [row._id ?? 'unknown', row.count]));
}

function sum(rows: { total: number }[]): number {
  return Math.round(rows.reduce((acc, row) => acc + (row.total ?? 0), 0) * 100) / 100;
}

@ApiTags('Administration')
@Controller('admin/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminAnalyticsController {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    @InjectModel(Post.name) private readonly posts: Model<Post>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(Favourite.name) private readonly favourites: Model<Favourite>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Platform analytics and revenue overview (ADM)' })
  @ApiQuery({ name: 'days', required: false, example: 30, description: 'Length of the reporting window, 1-365 days' })
  async overview(@Query('days') days = '30') {
    const windowDays = Math.min(365, Math.max(1, Number(days) || 30));
    const since = new Date(Date.now() - windowDays * 86_400_000);
    const revenueMatch = { status: { $in: REVENUE_STATUSES } };

    const [
      userTotal, usersByRole, usersByStatus, newUsers,
      flightStatuses, hotelStatuses,
      flightRevenue, hotelRevenue, flightWindowRevenue, hotelWindowRevenue,
      reviewStats, postStats, itineraryTotals, favouriteTotals,
      topHotels, topAirlines, flightTrend, hotelTrend,
    ] = await Promise.all([
      this.users.countDocuments({}),
      this.users.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      this.users.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.users.countDocuments({ createdAt: { $gte: since } }),
      this.flightBookings.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.hotelBookings.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.flightBookings.aggregate<{ total: number }>([{ $match: revenueMatch }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      this.hotelBookings.aggregate<{ total: number }>([{ $match: revenueMatch }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      this.flightBookings.aggregate<{ total: number }>([{ $match: { ...revenueMatch, createdAt: { $gte: since } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      this.hotelBookings.aggregate<{ total: number }>([{ $match: { ...revenueMatch, createdAt: { $gte: since } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      this.reviews.aggregate<{ count: number; averageRating: number; hidden: number }>([
        { $group: { _id: null, count: { $sum: 1 }, averageRating: { $avg: '$rating' }, hidden: { $sum: { $cond: ['$hidden', 1, 0] } } } },
      ]),
      this.posts.aggregate<{ _id: string; count: number; likes: number; comments: number }>([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            likes: { $sum: { $size: { $ifNull: ['$likes', []] } } },
            comments: { $sum: { $size: { $ifNull: ['$comments', []] } } },
          },
        },
      ]),
      this.itineraries.aggregate<{ total: number; publicCount: number }>([
        { $group: { _id: null, total: { $sum: 1 }, publicCount: { $sum: { $cond: [{ $eq: ['$visibility', 'Public'] }, 1, 0] } } } },
      ]),
      this.favourites.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      this.hotelBookings.aggregate<{ hotelId: string; bookings: number; revenue: number; name: string; city: string }>([
        { $match: revenueMatch },
        { $group: { _id: '$hotelId', bookings: { $sum: 1 }, revenue: { $sum: '$total' } } },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'hotels', localField: '_id', foreignField: '_id', as: 'hotel' } },
        { $unwind: { path: '$hotel', preserveNullAndEmptyArrays: true } },
        { $project: { _id: 0, hotelId: '$_id', bookings: 1, revenue: 1, name: '$hotel.name', city: '$hotel.city' } },
      ]),
      this.flightBookings.aggregate<{ airlineId: string; bookings: number; revenue: number; name: string }>([
        { $match: revenueMatch },
        { $lookup: { from: 'flights', localField: 'flightId', foreignField: '_id', as: 'flight' } },
        { $unwind: '$flight' },
        { $group: { _id: '$flight.airlineId', bookings: { $sum: 1 }, revenue: { $sum: '$total' } } },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'airlines', localField: '_id', foreignField: '_id', as: 'airline' } },
        { $unwind: { path: '$airline', preserveNullAndEmptyArrays: true } },
        { $project: { _id: 0, airlineId: '$_id', bookings: 1, revenue: 1, name: '$airline.name', code: '$airline.code' } },
      ]),
      this.flightBookings.aggregate<{ _id: string; bookings: number; revenue: number }>([
        { $match: { ...revenueMatch, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, bookings: { $sum: 1 }, revenue: { $sum: '$total' } } },
      ]),
      this.hotelBookings.aggregate<{ _id: string; bookings: number; revenue: number }>([
        { $match: { ...revenueMatch, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, bookings: { $sum: 1 }, revenue: { $sum: '$total' } } },
      ]),
    ]);

    const flightTotal = sum(flightRevenue);
    const hotelTotal = sum(hotelRevenue);
    const flightWindow = sum(flightWindowRevenue);
    const hotelWindow = sum(hotelWindowRevenue);
    const trendDates = [...new Set([...flightTrend, ...hotelTrend].map((row) => row._id))].sort();
    const trend = trendDates.map((date) => {
      const flights = flightTrend.find((row) => row._id === date);
      const hotels = hotelTrend.find((row) => row._id === date);
      return {
        date,
        flightBookings: flights?.bookings ?? 0,
        hotelBookings: hotels?.bookings ?? 0,
        revenue: Math.round(((flights?.revenue ?? 0) + (hotels?.revenue ?? 0)) * 100) / 100,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      windowDays,
      users: { total: userTotal, byRole: toMap(usersByRole), byStatus: toMap(usersByStatus), newInWindow: newUsers },
      flights: { bookingsByStatus: toMap(flightStatuses), revenue: flightTotal, revenueInWindow: flightWindow },
      hotels: { bookingsByStatus: toMap(hotelStatuses), revenue: hotelTotal, revenueInWindow: hotelWindow },
      revenue: {
        total: Math.round((flightTotal + hotelTotal) * 100) / 100,
        inWindow: Math.round((flightWindow + hotelWindow) * 100) / 100,
        byType: { flights: flightTotal, hotels: hotelTotal },
      },
      reviews: {
        total: reviewStats[0]?.count ?? 0,
        averageRating: Math.round((reviewStats[0]?.averageRating ?? 0) * 10) / 10,
        hidden: reviewStats[0]?.hidden ?? 0,
      },
      posts: {
        byStatus: toMap(postStats.map((row) => ({ _id: row._id, count: row.count }))),
        likes: postStats.reduce((acc, row) => acc + row.likes, 0),
        comments: postStats.reduce((acc, row) => acc + row.comments, 0),
      },
      itineraries: { total: itineraryTotals[0]?.total ?? 0, public: itineraryTotals[0]?.publicCount ?? 0 },
      favourites: { total: favouriteTotals.reduce((acc, row) => acc + row.count, 0), byType: toMap(favouriteTotals) },
      topHotels,
      topAirlines,
      trend,
    };
  }
}
