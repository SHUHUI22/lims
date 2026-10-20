import { Module } from '@nestjs/common';
import { MockUmController } from './mock-um.controller';
import { MockUmService } from './mock-um.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
   imports: [PrismaModule],
   controllers: [MockUmController],
   providers: [MockUmService],
   exports: [MockUmService],
})
export class MockUmModule {}

