import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Flight } from '../flights/flight.schema';
import { FlightBooking } from './flight-booking.schema';
import { Payment } from '../payments/payment.schema';

@Injectable()
export class FlightBookingsService {
  private readonly logger = new Logger(FlightBookingsService.name);

  constructor(
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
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
      const legs = booking.segments?.length
        ? booking.segments
        : [{ flightId: booking.flightId, cabin: booking.cabin, seats: booking.seats }];
      for (const leg of legs) {
        await this.flights.updateOne(
          { _id: leg.flightId },
          { $inc: { 'cabins.$[cabin].heldSeats': -leg.seats } },
          { arrayFilters: [{ 'cabin.category': leg.cabin, 'cabin.heldSeats': { $gte: leg.seats } }] },
        );
      }
    }
    if (expired.length) this.logger.log(`Expired ${expired.length} flight seat hold(s)`);
  }

  @Cron('*/30 * * * * *')
  async expireFlightChangeHolds() {
    const expired = await this.payments.find({
      status: 'Pending',
      changeFlightId: { $exists: true },
      changeHoldExpiresAt: { $lte: new Date() },
    }).limit(100).lean();
    for (const payment of expired) {
      const changed = await this.payments.updateOne(
        { _id: payment._id, status: 'Pending' },
        { $set: { status: 'Failed' } },
      );
      if (!changed.modifiedCount || !payment.changeFlightId || !payment.changeCabin || !payment.changeSeats) continue;
      await this.flights.updateOne(
        { _id: payment.changeFlightId },
        { $inc: { 'cabins.$[cabin].heldSeats': -payment.changeSeats } },
        {
          arrayFilters: [
            {
              'cabin.category': payment.changeCabin,
              'cabin.heldSeats': { $gte: payment.changeSeats },
            },
          ],
        },
      );
    }
    if (expired.length) this.logger.log(`Expired ${expired.length} flight-change hold(s)`);
  }

  @Cron('0 * * * * *')
  async completeArrivedFlights() {
    const flightIds = await this.flights.find({ arrivalAt: { $lte: new Date() } }).distinct('_id');
    if (flightIds.length) await this.bookings.updateMany(
      {
        status: 'Confirmed',
        $or: [
          { returnFlightId: { $in: flightIds } },
          { returnFlightId: null, flightId: { $in: flightIds } },
        ],
      },
      { $set: { status: 'Completed' } },
    );
  }
}
