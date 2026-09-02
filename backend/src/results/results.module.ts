import { Module } from '@nestjs/common';
import { ResultsController } from './results.controller';
import { ResultsService } from './results.service';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
   imports: [PrismaModule, StorageModule, NotificationModule],
   controllers: [ResultsController],
   providers: [ResultsService],
   exports: [ResultsService],
})
export class ResultsModule {}
