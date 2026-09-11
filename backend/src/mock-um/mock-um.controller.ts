import { Controller, Get, Param, Query } from '@nestjs/common';
import { MockUmService } from './mock-um.service';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';

@Controller('mock-um')
export class MockUmController {
   constructor(private readonly mockUmService: MockUmService) {}

   @Get('staff')
   getStaffList(@Query() query: GetStaffFilterDto) {
      return this.mockUmService.getStaffList(query);
   }

   @Get('staff/by-email/:email')
   getStaffByEmail(@Param('email') email: string) {
      return this.mockUmService.getStaffByEmail(email);
   }

   @Get('positions')
   getPositions() {
      return this.mockUmService.getPositions();
   }
}
