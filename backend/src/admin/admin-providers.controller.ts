import { Controller, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Airline } from '../airlines/airline.schema';
import { Flight } from '../flights/flight.schema';
import { Hotel } from '../hotels/hotels/hotel.schema';
import { FlightBooking } from '../flight-bookings/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/hotel-booking.schema';
import { Notification } from '../notifications/notification.schema';
import { AuditLog } from './audit-log.schema';

@Controller('admin/providers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminProvidersController {
  constructor(
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookings: Model<HotelBooking>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    @InjectModel(AuditLog.name) private readonly audit: Model<AuditLog>,
  ) {}

  @Patch('airlines/:id/deactivate')
  deactivateAirline(@Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    return this.setAirlineActive(id, false, admin.userId);
  }

  @Patch('airlines/:id/reactivate')
  reactivateAirline(@Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    return this.setAirlineActive(id, true, admin.userId);
  }

  @Patch('hotels/:id/deactivate')
  deactivateHotel(@Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    return this.setHotelActive(id, false, admin.userId);
  }

  @Patch('hotels/:id/reactivate')
  reactivateHotel(@Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    return this.setHotelActive(id, true, admin.userId);
  }

  @Patch(':type/:id/deactivate')
  async deactivateProvider(@Param('type') type: string, @Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    if (type === 'airline') return this.setAirlineActive(id, false, admin.userId);
    if (type === 'hotel') return this.setHotelActive(id, false, admin.userId);
    throw new NotFoundException('Unknown provider type');
  }

  @Patch(':type/:id/reactivate')
  async reactivateProvider(@Param('type') type: string, @Param('id') id: string, @CurrentUser() admin: { userId: string }) {
    if (type === 'airline') return this.setAirlineActive(id, true, admin.userId);
    if (type === 'hotel') return this.setHotelActive(id, true, admin.userId);
    throw new NotFoundException('Unknown provider type');
  }

  private async setAirlineActive(id: string, active: boolean, adminId: string) {
    const airline = await this.airlines.findByIdAndUpdate(id, { active }, { returnDocument: 'after' });
    if (!airline) throw new NotFoundException('Airline not found');
    const flightIds = await this.flights.find({ airlineId: airline._id }).distinct('_id');
    const bookings = await this.flightBookings.find({ flightId: { $in: flightIds }, status: 'Confirmed' }).distinct('userId');
    const recipients = new Set([...(airline.ownerId ? [String(airline.ownerId)] : []), ...bookings.map(String)]);
    await this.notify([...recipients], active ? 'Your airline is active again.' : 'This airline has been deactivated.', 'provider_status', airline._id);
    await this.audit.create({ adminId, action: active ? 'reactivate_airline' : 'deactivate_airline', entityType: 'airline', entityId: airline._id });
    return airline;
  }

  private async setHotelActive(id: string, active: boolean, adminId: string) {
    const hotel = await this.hotels.findByIdAndUpdate(id, { active }, { returnDocument: 'after' });
    if (!hotel) throw new NotFoundException('Hotel not found');
    const bookings = await this.hotelBookings.find({ hotelId: hotel._id, status: 'Confirmed' }).distinct('userId');
    const recipients = new Set([...(hotel.moderatorId ? [String(hotel.moderatorId)] : []), ...bookings.map(String)]);
    await this.notify([...recipients], active ? 'Your hotel is active again.' : 'This hotel has been deactivated.', 'provider_status', hotel._id);
    await this.audit.create({ adminId, action: active ? 'reactivate_hotel' : 'deactivate_hotel', entityType: 'hotel', entityId: hotel._id });
    return hotel;
  }

  private async notify(userIds: string[], message: string, type: string, providerId: Types.ObjectId) {
    if (!userIds.length) return;
    await this.notifications.insertMany(userIds.map((userId) => ({
      userId: new Types.ObjectId(userId), message, type, data: { providerId: String(providerId) },
    })));
  }
}
