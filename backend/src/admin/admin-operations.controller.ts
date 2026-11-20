import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Flight } from '../flights/flight.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { User } from '../users/schemas/user.schema';
import { AuditLog } from './audit-log.schema';

@ApiTags('Administration')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminOperationsController {
  constructor(
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
  ) {}

  @Get('bookings')
  @ApiOperation({
    summary: 'Inspect all platform bookings (ACC-17)',
    description: 'Filter by `type=flight|hotel`, `status`, `userId`, `reference`, `flightId` or `hotelId`. Results are paginated.',
  })
  @ApiQuery({ name: 'type', required: false, example: 'flight', enum: ['flight', 'hotel', 'all'] })
  @ApiQuery({ name: 'status', required: false, example: 'Confirmed' })
  @ApiQuery({ name: 'userId', required: false, example: '6afd8842c414c8a0d8d8107e' })
  @ApiQuery({ name: 'reference', required: false, example: 'FL-BONUS-3N8Q2' })
  @ApiQuery({ name: 'flightId', required: false, example: '6afdb5a8cbc198d7b789eadd' })
  @ApiQuery({ name: 'hotelId', required: false, example: '6afdb5a8cbc198d7b789eae2' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  async bookings(
    @Query('type') type = 'all',
    @Query('status') status?: string,
    @Query('userId') userId?: string,
    @Query('reference') reference?: string,
    @Query('flightId') flightId?: string,
    @Query('hotelId') hotelId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    if (!['all', 'flight', 'hotel'].includes(type)) throw new BadRequestException('Type must be all, flight or hotel');
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const wantsFlights = type === 'all' || type === 'flight';
    const wantsHotels = type === 'all' || type === 'hotel';

    const [flightItems, hotelItems] = await Promise.all([
      wantsFlights
        ? this.flightBookings.find(this.bookingFilter({ status, userId, reference }, flightId ? { flightId } : {}))
          .populate('userId', 'name email').populate('flightId', 'flightNumber departureAirport arrivalAirport departureAt')
          .sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
      wantsHotels
        ? this.hotelBookings.find(this.bookingFilter({ status, userId, reference }, hotelId ? { hotelId } : {}))
          .populate('userId', 'name email').populate('hotelId', 'name city country')
          .sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
    ]);
    const items = [
      ...flightItems.map((booking) => ({ ...booking, type: 'flight' })),
      ...hotelItems.map((booking) => ({ ...booking, type: 'hotel' })),
    ].sort((a, b) =>
      new Date((b as { createdAt?: Date }).createdAt ?? 0).getTime() -
      new Date((a as { createdAt?: Date }).createdAt ?? 0).getTime());

    return {
      items: items.slice((pageNo - 1) * pageSize, pageNo * pageSize),
      page: pageNo,
      pageSize,
      total: items.length,
      breakdown: { flights: flightItems.length, hotels: hotelItems.length },
    };
  }

  @Get('audit-logs')
  @ApiOperation({
    summary: 'Read administrative audit logs (GEN-07)',
    description: 'Filter by `action`, `adminId`, `entityType`, `entityId`, and an optional `from`/`to` date window.',
  })
  @ApiQuery({ name: 'action', required: false, example: 'suspend_account' })
  @ApiQuery({ name: 'adminId', required: false, example: '6afd883fc414c8a0d8d81070' })
  @ApiQuery({ name: 'entityType', required: false, example: 'user' })
  @ApiQuery({ name: 'entityId', required: false, example: '6afd8842c414c8a0d8d8107e' })
  @ApiQuery({ name: 'from', required: false, example: '2026-01-01' })
  @ApiQuery({ name: 'to', required: false, example: '2027-01-01' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  async auditLogsList(
    @Query('action') action?: string,
    @Query('adminId') adminId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const filter: Record<string, unknown> = {};
    if (action) filter.action = action;
    if (adminId && Types.ObjectId.isValid(adminId)) filter.adminId = new Types.ObjectId(adminId);
    if (entityType) filter.entityType = entityType;
    if (entityId && Types.ObjectId.isValid(entityId)) filter.entityId = new Types.ObjectId(entityId);
    if (from || to) {
      filter.createdAt = {
        ...(from ? { $gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { $lte: new Date(`${to}T23:59:59.999Z`) } : {}),
      };
    }
    const pageNo = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const [items, total] = await Promise.all([
      this.auditLogs.find(filter).populate('adminId', 'name email').sort({ createdAt: -1 })
        .skip((pageNo - 1) * pageSize).limit(pageSize).lean(),
      this.auditLogs.countDocuments(filter),
    ]);
    return { items, page: pageNo, pageSize, total };
  }

  private bookingFilter(common: Record<string, unknown>, specific: Record<string, unknown>) {
    const filter: Record<string, unknown> = { ...specific };
    if (common.status) filter.status = common.status;
    if (common.userId && Types.ObjectId.isValid(common.userId as string)) {
      filter.userId = new Types.ObjectId(common.userId as string);
    }
    if (common.reference) filter.reference = common.reference;
    return filter;
  }
}
