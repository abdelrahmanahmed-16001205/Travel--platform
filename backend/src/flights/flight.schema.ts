import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class Cabin {
  @Prop({ required: true, enum: ['Economy', 'Premium Economy', 'Business', 'First'] }) category: string;
  @Prop({ required: true, min: 1 }) seats: number;
  @Prop({ required: true, min: 0 }) bookedSeats: number;
  @Prop({ required: true, min: 0 }) heldSeats: number;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ default: 0, min: 0 }) freeBags: number;
  @Prop({ default: 0, min: 0 }) bagWeightKg: number;
}

@Schema({ timestamps: true })
export class Flight {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Airline', required: true, index: true }) airlineId: Types.ObjectId;
  @Prop({ required: true, trim: true }) flightNumber: string;
  @Prop({ required: true, uppercase: true, trim: true, index: true }) departureAirport: string;
  @Prop({ required: true, uppercase: true, trim: true, index: true }) arrivalAirport: string;
  @Prop({ required: true, type: Date, index: true }) departureAt: Date;
  @Prop({ required: true, type: Date }) arrivalAt: Date;
  @Prop({ type: [Cabin], default: [] }) cabins: Cabin[];
  @Prop({ type: String, enum: ['Scheduled', 'Cancelled', 'Departed'], default: 'Scheduled', index: true }) status: string;
  @Prop({ default: 0, min: 0 }) extraBagPrice: number;
  @Prop({ default: 0, min: 0 }) maxExtraBags: number;
  @Prop({ type: [Object], default: [] }) cancellationTiers: { daysBefore: number; refundPercent: number }[];
  /** Demand season applied when the fare was generated, e.g. "New Year peak". */
  @Prop({ trim: true }) season?: string;
  /** Bumped inside the seat-assignment transaction so two concurrent picks conflict. */
  @Prop({ default: 0, min: 0 }) seatMapVersion: number;
}

export const FlightSchema = SchemaFactory.createForClass(Flight);
FlightSchema.index({ airlineId: 1, flightNumber: 1, departureAt: 1 }, { unique: true });
FlightSchema.index({ departureAirport: 1, arrivalAirport: 1, departureAt: 1, status: 1 });
