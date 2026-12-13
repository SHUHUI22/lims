import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { MockUmService } from './mock-um.service';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';

/**
 * The UM directory as the frontend sees it. The route has no "mock" in it, so the frontend
 * stays the same when the mock directory is replaced by UM's real one. Logged-in users only.
 */
@Controller('um-directory')
@UseGuards(AuthGuard('jwt'))
export class UmDirectoryController {
   constructor(private readonly umDirectory: MockUmService) {}

   // staff for the supervisor and approver searches
   @Get('staff')
   getStaffList(@Query() query: GetStaffFilterDto) {
      return this.umDirectory.getStaffList(query);
   }

   // management positions (HOD, Dean, ...) for the approver configuration
   @Get('positions')
   getPositions() {
      return this.umDirectory.getPositions();
   }
}
