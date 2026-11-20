import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ _id: false })
export class ReservedRoom {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true }) roomId: Types.ObjectId;
  @Prop({ required: true }) roomName: string;
  @Prop({ required: true, min: 1 }) maxOccupancy: number;
  @Prop({ required: true, min: 1 }) adults: number;
  @Prop({ default: 0, min: 0 }) children: number;
  @Prop({ required: true, min: 0 }) pricePerNight: number;
}

@Schema({ timestamps: true })
export class HotelBooking {
  @Prop({ required: true, unique: true, index: true }) reference: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Hotel', required: true, index: true }) hotelId: Types.ObjectId;
  @Prop({ type: [ReservedRoom], required: true }) rooms: ReservedRoom[];
  @Prop({ required: true, type: Date, index: true }) checkIn: Date;
  @Prop({ required: true, type: Date, index: true }) checkOut: Date;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop({ type: String, enum: ['Pending Payment', 'Confirmed', 'Completed', 'Expired', 'Cancelled'], default: 'Pending Payment', index: true }) status: string;
  @Prop({ type: Date, required: true, index: true }) holdExpiresAt: Date;
  @Prop({ default: false }) policiesAccepted: boolean;
  @Prop({ type: Date }) policiesAcceptedAt?: Date;
}

export const HotelBookingSchema = SchemaFactory.createForClass(HotelBooking);
HotelBookingSchema.index({ hotelId: 1, status: 1, checkIn: 1, checkOut: 1 });
