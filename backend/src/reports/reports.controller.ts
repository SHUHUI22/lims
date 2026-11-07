import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ReportsService } from './reports.service';
import { GetBookingReportDto } from './dto/get-booking-report.dto';
import { GetEquipmentReportDto } from './dto/get-equipment-report.dto';
import { GetCreditRevenueReportDto } from './dto/get-credit-revenue-report.dto';
import { GetSurveyReportDto } from './dto/get-survey-report.dto';
import { GetStarReportDto } from './dto/get-star-report.dto';

@Controller('reports')
@UseGuards(AuthGuard('jwt'))
export class ReportsController {
   constructor(private reportsService: ReportsService) {}

   @Get('filters')
   getFilters(@Req() req: any) {
      return this.reportsService.getFilterOptions(req.user);
   }

   @Get('booking')
   getBookingReport(@Req() req: any, @Query() query: GetBookingReportDto) {
      return this.reportsService.getBookingReport(req.user, query);
   }

   @Get('credit-revenue')
   getCreditRevenueReport(@Req() req: any, @Query() query: GetCreditRevenueReportDto) {
      return this.reportsService.getCreditRevenueReport(req.user, query);
   }

   @Get('survey')
   getSurveyReport(@Req() req: any, @Query() query: GetSurveyReportDto) {
      return this.reportsService.getSurveyReport(req.user, query);
   }

   @Get('star')
   async getStarReport(@Req() req: any, @Query() query: GetStarReportDto) {
      try {
         return await this.reportsService.getStarReport(req.user, query);
      } catch (err) {
         console.error('[ReportsController.getStarReport] Error:', err);
         throw err;
      }
   }

   @Get('equipment/overview')
   getEquipmentOverviewReport(@Req() req: any, @Query() query: GetEquipmentReportDto) {
      return this.reportsService.getEquipmentOverviewReport(req.user, query);
   }

   @Get('equipment/usage-logs')
   getEquipmentUsageLogsReport(@Req() req: any, @Query() query: GetEquipmentReportDto) {
      return this.reportsService.getEquipmentUsageLogsReport(req.user, query);
   }

   @Get('equipment/maintenance-history')
   getEquipmentMaintenanceHistoryReport(@Req() req: any, @Query() query: GetEquipmentReportDto) {
      return this.reportsService.getEquipmentMaintenanceHistoryReport(req.user, query);
   }

   @Get('equipment/calibration-history')
   getEquipmentCalibrationHistoryReport(@Req() req: any, @Query() query: GetEquipmentReportDto) {
      return this.reportsService.getEquipmentCalibrationHistoryReport(req.user, query);
   }

   @Get('equipment/breakdown-history')
   getEquipmentBreakdownHistoryReport(@Req() req: any, @Query() query: GetEquipmentReportDto) {
      return this.reportsService.getEquipmentBreakdownHistoryReport(req.user, query);
   }
}

