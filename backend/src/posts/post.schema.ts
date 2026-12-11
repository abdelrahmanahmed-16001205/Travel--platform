import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class PostComment {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true }) userId: Types.ObjectId;
  @Prop({ required: true, maxlength: 500 }) body: string;
  @Prop({ type: MongooseSchema.Types.ObjectId }) parentCommentId?: Types.ObjectId;
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'User', default: [] }) likes: Types.ObjectId[];
  @Prop({ default: Date.now }) createdAt: Date;
  @Prop({ default: false }) hidden: boolean;
}

@Schema({ timestamps: true })
export class Post {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) authorId: Types.ObjectId;
  @Prop({ required: true, trim: true }) title: string;
  @Prop({ required: true }) body: string;
  @Prop({ type: [String], default: [] }) tags: string[];
  @Prop({ type: [String], default: [] }) images: string[];
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'Itinerary', default: [] }) itineraries: Types.ObjectId[];
  @Prop({ type: String, enum: ['Draft', 'Published'], default: 'Draft', index: true }) status: string;
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'User', default: [] }) likes: Types.ObjectId[];
  @Prop({ type: [PostComment], default: [] }) comments: PostComment[];
  @Prop({ default: false, index: true }) hidden: boolean;
}

export const PostSchema = SchemaFactory.createForClass(Post);
PostSchema.index({ title: 'text', body: 'text', tags: 'text' });
