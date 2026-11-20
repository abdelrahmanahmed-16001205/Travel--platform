import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ _id: false })
export class ReviewReply {
  @Prop({ required: true, maxlength: 1000 }) body: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true }) repliedBy: Types.ObjectId;
  @Prop({ default: Date.now }) repliedAt: Date;
  @Prop({ default: Date.now }) editedAt: Date;
}

@Schema({ timestamps: true })
export class Review {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'HotelBooking', required: true, unique: true, index: true }) bookingId: Types.ObjectId;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Hotel', required: true, index: true }) hotelId: Types.ObjectId;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ required: true, min: 1, max: 5 }) rating: number;
  @Prop({ default: '', maxlength: 1000 }) body: string;
  @Prop({ type: ReviewReply }) reply?: ReviewReply;
  @Prop({ default: false, index: true }) hidden: boolean;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ hotelId: 1, createdAt: -1 });
