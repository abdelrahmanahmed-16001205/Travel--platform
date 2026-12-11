import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class FlightBookingSegment {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Flight', required: true }) flightId: Types.ObjectId;
  @Prop({ required: true }) cabin: string;
  @Prop({ required: true, min: 1 }) seats: number;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop({ type: [String], default: [] }) seatNumbers: string[];
}

@Schema({ timestamps: true })
export class FlightBooking {
  @Prop({ required: true, unique: true, index: true }) reference: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Flight', required: true, index: true }) flightId: Types.ObjectId;
  @Prop({ required: true }) cabin: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Flight', index: true }) returnFlightId?: Types.ObjectId;
  @Prop() returnCabin?: string;
  @Prop({ type: [FlightBookingSegment], default: [] }) segments: FlightBookingSegment[];
  @Prop({ required: true, min: 1 }) seats: number;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop({ type: String, enum: ['Pending Payment', 'Confirmed', 'Completed', 'Expired', 'Cancelled'], default: 'Pending Payment', index: true }) status: string;
  @Prop({ type: Date, required: true, index: true }) holdExpiresAt: Date;
  @Prop({ type: [Object], default: [] }) passengers: {
    fullName: string; dateOfBirth: Date; passportNumber: string; type: 'adult' | 'child' | 'infant';
    extraBags: number; extraBagWeightKg: number;
  }[];
  @Prop({ type: [String], default: [] }) seatNumbers: string[];
  @Prop({ default: false }) policiesAccepted: boolean;
  @Prop({ type: Date }) policiesAcceptedAt?: Date;
}

export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
