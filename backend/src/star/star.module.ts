import { Module } from '@nestjs/common';
import { StarController } from './star.controller';
import { StarService } from './star.service';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';

@Module({
   imports: [PrismaModule, StorageModule],
   controllers: [StarController],
   providers: [StarService],
   exports: [StarService],
})
export class StarModule {}
