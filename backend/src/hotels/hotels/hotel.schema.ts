import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class RoomDateRange {
  @Prop({ required: true, type: Date }) start: Date;
  @Prop({ required: true, type: Date }) end: Date;
}

@Schema()
export class HotelRoom {
  @Prop({ required: true, trim: true }) roomName: string;
  @Prop({ required: true, trim: true }) type: string;
  @Prop({ required: true, min: 1 }) beds: number;
  @Prop({ required: true, min: 1 }) maxOccupancy: number;
  @Prop({ required: true, min: 0 }) pricePerNight: number;
  @Prop({ default: true }) active: boolean;
  @Prop({ type: [RoomDateRange], default: [] }) availableRanges: RoomDateRange[];
  @Prop({ type: [RoomDateRange], default: [] }) blockedRanges: RoomDateRange[];
}

@Schema({ timestamps: true })
export class Hotel {
  @Prop({ required: true, trim: true, index: true }) name: string;
  @Prop({ required: true, trim: true }) address: string;
  @Prop({ required: true, trim: true, index: true }) city: string;
  @Prop({ required: true, trim: true, index: true }) country: string;
  @Prop({ default: '' }) description: string;
  @Prop({ type: [String], default: [] }) photos: string[];
  @Prop({ type: [String], default: [] }) amenities: string[];
  @Prop({ min: 1, max: 5, default: 1 }) stars: number;
  @Prop({ default: '14:00' }) checkInTime: string;
  @Prop({ default: '11:00' }) checkOutTime: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', index: true }) moderatorId?: Types.ObjectId;
  @Prop({ default: true, index: true }) active: boolean;
  // Every reservation touches this counter so concurrent holds for the same hotel serialize.
  @Prop({ default: 0 }) reservationVersion: number;
  @Prop({ type: [HotelRoom], default: [] }) rooms: HotelRoom[];
  @Prop({ type: [Object], default: [] }) cancellationTiers: { daysBefore: number; refundPercent: number }[];
  @Prop({ type: [String], default: [] }) acceptedPayments: string[];
  @Prop({ default: '' }) policyNotes: string;
  @Prop({ default: 0, min: 0 }) averageRating: number;
  @Prop({ default: 0, min: 0 }) ratingCount: number;
}

export const HotelSchema = SchemaFactory.createForClass(Hotel);
