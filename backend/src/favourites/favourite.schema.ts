import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Favourite {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: String, enum: ['flight', 'hotel', 'itinerary'], required: true }) type: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true }) targetId: Types.ObjectId;
  @Prop({ default: '' }) label: string;
  @Prop({ default: '' }) subtitle: string;
}

export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
FavouriteSchema.index({ userId: 1, type: 1, targetId: 1 }, { unique: true });
