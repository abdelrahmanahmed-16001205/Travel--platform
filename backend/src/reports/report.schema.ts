import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Report {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) reporterId: Types.ObjectId;
  @Prop({ required: true, enum: ['post', 'comment', 'review', 'itinerary'], index: true }) contentType: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true }) contentId: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 500 }) reason: string;
  @Prop({ type: String, enum: ['open', 'dismissed', 'hidden', 'deleted'], default: 'open', index: true }) status: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) resolvedBy?: Types.ObjectId;
  @Prop() resolution?: string;
}

export const ReportSchema = SchemaFactory.createForClass(Report);
ReportSchema.index({ reporterId: 1, contentType: 1, contentId: 1 }, { unique: true });
