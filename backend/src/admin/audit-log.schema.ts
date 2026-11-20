import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class AuditLog {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) adminId: Types.ObjectId;
  @Prop({ required: true, trim: true, index: true }) action: string;
  @Prop({ required: true, trim: true }) entityType: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true }) entityId: Types.ObjectId;
  @Prop({ type: Object, default: {} }) details: Record<string, unknown>;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
