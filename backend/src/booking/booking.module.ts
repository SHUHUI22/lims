import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { NotificationModule } from '../notification/notification.module';

@Module({
   imports: [PrismaModule, NotificationModule],
   controllers: [BookingController],
   providers: [BookingService],
   exports: [BookingService],
})
export class BookingModule {}
