import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MailMessage } from './mail.schema';

export type MailPurpose =
  | 'email-verification'
  | 'password-reset'
  | 'booking-confirmed'
  | 'booking-cancelled'
  | 'flight-change'
  | 'review-reply';

export interface OutgoingMail {
  to: string;
  subject: string;
  body: string;
  purpose: MailPurpose;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@InjectModel(MailMessage.name) private readonly messages: Model<MailMessage>) {}

  /**
   * Queues a transactional message. Delivery is local: the message is stored in
   * the mail outbox so it can be verified from Swagger and the admin panel.
   * A production deployment would hand the same object to an SMTP transport.
   */
  async send(mail: OutgoingMail) {
    const message = await this.messages.create({
      to: mail.to.trim().toLowerCase(),
      subject: mail.subject,
      body: mail.body,
      purpose: mail.purpose,
      delivered: true,
      deliveredAt: new Date(),
    });
    this.logger.log(`Mail (${mail.purpose}) queued for ${message.to}`);
    return message;
  }

  list(page: string | number = 1, purpose?: string) {
    const pageNo = Math.max(1, Number(page) || 1);    const filter = purpose ? { purpose } : {};
    return Promise.all([
      this.messages.find(filter).sort({ createdAt: -1 }).skip((pageNo - 1) * 20).limit(20).lean(),
      this.messages.countDocuments(filter),
    ]).then(([items, total]) => ({ items, page: pageNo, pageSize: 20, total }));
  }

  async markRead(id: string) {
    const message = await this.messages.findByIdAndUpdate(id, { read: true }, { returnDocument: 'after' });
    return message;
  }
}
