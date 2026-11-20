import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MailMessageDocument = HydratedDocument<MailMessage>;

/**
 * Local mail outbox.
 *
 * The platform sends transactional mail (verification, password reset, booking
 * updates) through MailService. In local development no SMTP relay is
 * configured, so every message is persisted here and can be inspected by an
 * administrator through GET /api/admin/mail. Swapping in a real relay means
 * changing MailService only; callers stay the same.
 */
@Schema({ timestamps: true })
export class MailMessage {
  @Prop({ required: true, lowercase: true, trim: true, index: true })
  to: string;

  @Prop({ required: true, trim: true })
  subject: string;

  @Prop({ required: true, default: '' })
  body: string;

  @Prop({ required: true, trim: true, index: true })
  purpose: string;

  @Prop({ default: false, index: true })
  delivered: boolean;

  @Prop({ type: Date })
  deliveredAt?: Date;

  @Prop({ default: false })
  read: boolean;
}

export const MailMessageSchema = SchemaFactory.createForClass(MailMessage);
MailMessageSchema.index({ createdAt: -1 });
