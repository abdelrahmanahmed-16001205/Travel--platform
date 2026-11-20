import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Flight } from './flight.schema';

@Injectable()
export class FlightsService {
  constructor(@InjectModel(Flight.name) private readonly flights: Model<Flight>) {}

  @Cron('0 * * * * *')
  async markDepartedFlights() {
    await this.flights.updateMany(
      { status: 'Scheduled', departureAt: { $lte: new Date() } },
      { $set: { status: 'Departed' } },
    );
  }
}
