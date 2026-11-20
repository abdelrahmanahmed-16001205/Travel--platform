import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MailController } from './mail.controller';
import { MailService } from './mail.service';
import { MailMessage, MailMessageSchema } from './mail.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: MailMessage.name, schema: MailMessageSchema }])],
  controllers: [MailController],
  providers: [MailService],
  exports: [MailService, MongooseModule],
})
export class MailModule {}
