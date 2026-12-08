import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { MockUmService } from './mock-um.service';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';
import { GetUsersFilterDto } from './dto/get-users-filter.dto';

@Controller('mock-um')
export class MockUmController {
   constructor(private readonly mockUmService: MockUmService) {}

   @Get('users')
   getUsersList(@Query() query: GetUsersFilterDto) {
      return this.mockUmService.getAllUsers(query);
   }

   @Get('users/by-email/:email')
   getUserByEmail(@Param('email') email: string) {
      const user = this.mockUmService.getUserByEmail(email);
      if (!user) {
         throw new NotFoundException({ code: 'user_not_found' });
      }
      return user;
   }

   @Get('users/by-id/:id')
   getUserById(@Param('id') id: string) {
      const user = this.mockUmService.getUserByMatricOrStaffId(id);
      if (!user) {
         throw new NotFoundException({ code: 'user_not_found' });
      }
      return user;
   }

   @Get('staff')
   async getStaffList(@Query() query: GetStaffFilterDto) {
      return this.mockUmService.getStaffList(query);
   }

   @Get('staff/by-email/:email')
   async getStaffByEmail(@Param('email') email: string) {
      return this.mockUmService.getStaffByEmail(email);
   }


   @Get('positions')
   getPositions() {
      return this.mockUmService.getPositions();
   }
}

