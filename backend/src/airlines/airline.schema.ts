import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Airline {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, uppercase: true, trim: true, unique: true }) code: string;
  @Prop({ default: '' }) logoUrl: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) ownerId?: Types.ObjectId;
  @Prop({ default: true }) active: boolean;
  @Prop({ type: Object, default: {} }) baggagePolicy: {
    freeBags: number; bagWeightKg: number; extraBagPrice: number; maxExtraBags: number; notes?: string;
  };
  @Prop({ type: [Object], default: [] }) cancellationPolicy: { daysBefore: number; refundPercent: number }[];
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
