import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
   constructor(private dashboardService: DashboardService) {}

   @Get('admin')
   @UseGuards(AuthGuard('jwt'))
   async getAdminDashboard(
      @Req() req: any,
      @Query('labId') labId?: string,
      @Query('period') period?: 'weekly' | 'monthly'
   ) {
      return this.dashboardService.getAdminStats(req.user, labId, period || 'monthly');
   }
}
