import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Flight } from '../flights/flight.schema';
import { FlightBooking } from './flight-booking.schema';

@Injectable()
export class FlightBookingsService {
  private readonly logger = new Logger(FlightBookingsService.name);

  constructor(
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
  ) {}

  // Expired holds release their seats so search results stay accurate.
  @Cron('*/30 * * * * *')
  async expireHolds() {
    const expired = await this.bookings.find({ status: 'Pending Payment', holdExpiresAt: { $lte: new Date() } }).limit(100).lean();
    for (const booking of expired) {
      const changed = await this.bookings.updateOne(
        { _id: booking._id, status: 'Pending Payment' },
        { $set: { status: 'Expired' } },
      );
      if (!changed.modifiedCount) continue;
      await this.flights.updateOne(
        { _id: booking.flightId },
        { $inc: { 'cabins.$[cabin].heldSeats': -booking.seats } },
        { arrayFilters: [{ 'cabin.category': booking.cabin, 'cabin.heldSeats': { $gte: booking.seats } }] },
      );
    }
    if (expired.length) this.logger.log(`Expired ${expired.length} flight seat hold(s)`);
  }

  @Cron('0 * * * * *')
  async completeArrivedFlights() {
    const flightIds = await this.flights.find({ arrivalAt: { $lte: new Date() } }).distinct('_id');
    if (flightIds.length) await this.bookings.updateMany(
      { flightId: { $in: flightIds }, status: 'Confirmed' }, { $set: { status: 'Completed' } },
    );
  }
}
