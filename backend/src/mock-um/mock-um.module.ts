import { Module } from '@nestjs/common';
import { UmDirectoryController } from './um-directory.controller';
import { MockUmService } from './mock-um.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
   imports: [PrismaModule],
   controllers: [UmDirectoryController],
   providers: [MockUmService],
   exports: [MockUmService],
})
export class MockUmModule {}

