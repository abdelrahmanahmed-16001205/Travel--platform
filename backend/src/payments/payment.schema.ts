import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Payment {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: String, enum: ['FlightBooking', 'HotelBooking'], required: true }) bookingModel: 'FlightBooking' | 'HotelBooking';
  @Prop({ type: MongooseSchema.Types.ObjectId, refPath: 'bookingModel', required: true, index: true }) bookingId: Types.ObjectId;
  @Prop({ required: true, unique: true, index: true }) stripePaymentId: string;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true, lowercase: true, default: () => (process.env.PLATFORM_CURRENCY ?? 'EGP').toLowerCase() }) currency: string;
  @Prop({ type: String, enum: ['Pending', 'Succeeded', 'Failed', 'Refunded'], default: 'Pending' }) status: string;
  @Prop({ type: String, enum: ['Pending', 'Refunded', 'Failed'] }) refundStatus?: string;
  @Prop() stripeRefundId?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Flight' }) changeFlightId?: Types.ObjectId;
  @Prop() changeCabin?: string;
  @Prop() changePreviousFlightId?: Types.ObjectId;
  @Prop() changePreviousCabin?: string;
  @Prop() changeNewTotal?: number;
  @Prop({ min: 1 }) changeSeats?: number;
  @Prop({ type: Date }) changeHoldExpiresAt?: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
