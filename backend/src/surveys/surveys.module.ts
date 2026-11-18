import { Module } from '@nestjs/common';
import { SurveysController } from './surveys.controller';
import { SurveysService } from './surveys.service';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
   imports: [PrismaModule, NotificationModule],
   controllers: [SurveysController],
   providers: [SurveysService],
   exports: [SurveysService],
})
export class SurveysModule {}
