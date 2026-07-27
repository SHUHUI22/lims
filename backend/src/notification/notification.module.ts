import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { PrismaModule } from '../prisma/prisma.module';
import { MailerModule } from '@nestjs-modules/mailer';

@Module({
   imports: [PrismaModule, MailerModule],
   controllers: [NotificationController],
   providers: [NotificationService],
   exports: [NotificationService],
 })
export class NotificationModule {}

