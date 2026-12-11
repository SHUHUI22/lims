import {
   Controller,
   Get,
   Post,
   Put,
   Delete,
   Body,
   Param,
   Query,
   Req,
   UseGuards,
   UseInterceptors,
   UploadedFile,
   BadRequestException,
   ParseIntPipe,
   ParseUUIDPipe,
   ParseEnumPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { StarRtpStatus } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { StarService } from './star.service';
import { StorageService } from '../storage/storage.service';
import { SaveSafetyComplianceDraftDto } from './dto/save-sc-draft.dto';
import { SubmitSafetyComplianceDto } from './dto/submit-sc.dto';
import { SaveSelfAuditDraftDto } from './dto/save-self-audit-draft.dto';
import { SubmitSelfAuditDto } from './dto/submit-self-audit.dto';
import { SaveRtpPlanDto } from './dto/save-rtp-plan.dto';
import { CompleteRtpDto } from './dto/complete-rtp.dto';
import { VerifyRtpDto } from './dto/verify-rtp.dto';
import { RequestRtpRevisionDto } from './dto/request-rtp-revision.dto';
import { AssignAuditorDto } from './dto/assign-auditor.dto';

// ?year= is optional; anything that is not a whole number is a 400 instead of NaN reaching the database
const optionalYear = new ParseIntPipe({ optional: true });

// ?status= is optional: an RTP status, or ALL for no filter; anything else is a 400 instead of a database error
const optionalRtpStatus = new ParseEnumPipe({ ...StarRtpStatus, ALL: 'ALL' }, { optional: true });
import { SaveVerificationAuditDraftDto } from './dto/save-verification-audit-draft.dto';
import { SubmitVerificationAuditDto } from './dto/submit-verification-audit.dto';
import { RequestReauditDto } from './dto/request-reaudit.dto';
import { RecordCommitteeDecisionDto } from './dto/record-committee-decision.dto';
import { InitiateCycleDto } from './dto/initiate-cycle.dto';
import { diskUploadOptions } from '../common/upload/upload-options';

const uploadEvidenceOptions = diskUploadOptions((req) => {
   const type = req.query?.type;
   if (type === 'self-audit') return 'star/self-audit';
   if (type === 'verification' || type === 'verification-audit') return 'star/verification';
   if (type === 'rtp') return 'star/rtp';
   if (type === 'committee') return 'star/committee';
   if (type === 'sc') return 'star/sc';
   return 'star/evidence';
});

@Controller('star')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class StarController {
   constructor(
      private readonly starService: StarService,
      private readonly storageService: StorageService,
   ) {}

   @Get('labs')
   async getUserLabs(@Req() req: any, @Query('year', optionalYear) cycleYear?: number) {
      return this.starService.getUserLabs(req.user, cycleYear);
   }

   @Get('monitoring-overview')
   @Roles('SUPER_ADMIN', 'PTJ_ADMIN')
   async getMonitoringOverview(@Req() req: any, @Query('year', optionalYear) cycleYear?: number) {
      return this.starService.getMonitoringOverview(req.user, cycleYear);
   }

   @Get('safety-compliance/:labId')
   async getSafetyComplianceOverview(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Query('year', optionalYear) cycleYear?: number
   ) {
      return this.starService.getSafetyComplianceOverview(req.user, labId, cycleYear);
   }

   @Post('safety-compliance/draft')
   async saveDraft(@Req() req: any, @Body() body: SaveSafetyComplianceDraftDto) {
      return this.starService.saveDraft(req.user, body);
   }

   @Post('safety-compliance/submit')
   async submitSafetyCompliance(@Req() req: any, @Body() body: SubmitSafetyComplianceDto) {
      return this.starService.submitSafetyCompliance(req.user, body);
   }

   @Get('self-audit/:labId')
   async getSelfAuditOverview(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Query('year', optionalYear) cycleYear?: number
   ) {
      return this.starService.getSelfAuditOverview(req.user, labId, cycleYear);
   }

   @Post('self-audit/draft')
   async saveSelfAuditDraft(@Req() req: any, @Body() body: SaveSelfAuditDraftDto) {
      return this.starService.saveSelfAuditDraft(req.user, body);
   }

   @Post('self-audit/submit')
   async submitSelfAudit(@Req() req: any, @Body() body: SubmitSelfAuditDto) {
      return this.starService.submitSelfAudit(req.user, body);
   }

   @Get('verification-audit/:labId')
   async getVerificationAuditOverview(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Query('year', optionalYear) cycleYear?: number
   ) {
      return this.starService.getVerificationAuditOverview(req.user, labId, cycleYear);
   }

   @Post('verification-audit/draft')
   async saveVerificationAuditDraft(@Req() req: any, @Body() body: SaveVerificationAuditDraftDto) {
      return this.starService.saveVerificationAuditDraft(req.user, body);
   }

   @Post('verification-audit/submit')
   async submitVerificationAudit(@Req() req: any, @Body() body: SubmitVerificationAuditDto) {
      return this.starService.submitVerificationAudit(req.user, body);
   }

   @Post('admin/request-reaudit')
   @Roles('SUPER_ADMIN')
   async requestReaudit(@Req() req: any, @Body() body: RequestReauditDto) {
      return this.starService.requestReaudit(req.user, body);
   }

   @Post('admin/committee-decision')
   @Roles('SUPER_ADMIN')
   async recordCommitteeDecision(@Req() req: any, @Body() body: RecordCommitteeDecisionDto) {
      return this.starService.recordCommitteeDecision(req.user, body);
   }

   @Get('audit/history/:labId')
   async getAuditHistory(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Query('year', optionalYear) cycleYear?: number
   ) {
      return this.starService.getAuditHistory(req.user, labId, cycleYear);
   }

   @Get('labs/:labId/staff')
   async getLabStaff(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      return this.starService.getLabStaff(req.user, labId);
   }

   @Get('labs/:labId/rtps')
   async getCycleRtps(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Query('year', optionalYear) cycleYear?: number,
      @Query('source') source?: string,
      @Query('status', optionalRtpStatus) status?: string
   ) {
      return this.starService.getCycleRtps(req.user, labId, cycleYear, source, status);
   }

   @Put('rtp/:rtpId/plan')
   async updateRtpPlan(
      @Param('rtpId', ParseUUIDPipe) rtpId: string,
      @Req() req: any,
      @Body() body: SaveRtpPlanDto
   ) {
      return this.starService.updateRtpPlan(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/complete')
   async completeRtp(
      @Param('rtpId', ParseUUIDPipe) rtpId: string,
      @Req() req: any,
      @Body() body: CompleteRtpDto
   ) {
      return this.starService.completeRtp(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/verify')
   @Roles('SUPER_ADMIN')
   async verifyRtp(
      @Param('rtpId', ParseUUIDPipe) rtpId: string,
      @Req() req: any,
      @Body() body: VerifyRtpDto
   ) {
      return this.starService.verifyRtp(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/request-revision')
   @Roles('SUPER_ADMIN')
   async requestRtpRevision(
      @Param('rtpId', ParseUUIDPipe) rtpId: string,
      @Req() req: any,
      @Body() body: RequestRtpRevisionDto
   ) {
      return this.starService.requestRtpRevision(rtpId, req.user, body);
   }

   @Get('labs/:labId/eligible-auditors')
   @Roles('SUPER_ADMIN')
   async getEligibleAuditors(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      return this.starService.getEligibleAuditors(req.user, labId);
   }

   @Post('labs/:labId/assign-auditor')
   @Roles('SUPER_ADMIN')
   async assignVerificationAuditor(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body() body: AssignAuditorDto
   ) {
      return this.starService.assignVerificationAuditor(req.user, labId, body);
   }

   @Post('labs/:labId/initiate-cycle')
   async initiateAuditCycle(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body() body: InitiateCycleDto
   ) {
      return this.starService.initiateAuditCycle(req.user, labId, body.year);
   }

   @Get('labs/:labId/history')
   async getLabCycleHistory(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      return this.starService.getLabCycleHistory(req.user, labId);
   }

   @Get('my-assigned-audits')
   async getMyAssignedAudits(@Req() req: any) {
      return this.starService.getMyAssignedAudits(req.user);
   }

   @Post('upload-evidence')
   @UseInterceptors(FileInterceptor('file', uploadEvidenceOptions))
   async uploadEvidence(@UploadedFile() file?: any, @Query('type') type?: string) {
      if (!file) {
         throw new BadRequestException({ code: 'file_required' });
      }
      let subfolder = 'star/evidence';
      if (type === 'self-audit') {
         subfolder = 'star/self-audit';
      } else if (type === 'verification' || type === 'verification-audit') {
         subfolder = 'star/verification';
      } else if (type === 'rtp') {
         subfolder = 'star/rtp';
      } else if (type === 'committee') {
         subfolder = 'star/committee';
      } else if (type === 'sc') {
         subfolder = 'star/sc';
      }

      return this.storageService.uploadFile(file, subfolder);
   }

   @Delete('evidence')
   async deleteEvidence(@Query('fileUrl') fileUrl: string) {
      if (!fileUrl) {
         throw new BadRequestException({ code: 'required_field_missing' });
      }
      // must resolve inside uploads/star, so "uploads/star/../../.env" is refused
      if (!this.storageService.resolveUploadPath(fileUrl, 'star')) {
         throw new BadRequestException({ code: 'invalid_file_path' });
      }
      this.storageService.deleteFile(fileUrl);
      return { success: true };
   }
}
