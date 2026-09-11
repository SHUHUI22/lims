import { Module } from '@nestjs/common';
import { MockUmController } from './mock-um.controller';
import { MockUmService } from './mock-um.service';

@Module({
   controllers: [MockUmController],
   providers: [MockUmService],
   exports: [MockUmService],
})
export class MockUmModule {}
