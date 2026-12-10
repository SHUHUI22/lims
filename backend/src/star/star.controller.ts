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
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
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
import { SaveVerificationAuditDraftDto } from './dto/save-verification-audit-draft.dto';
import { SubmitVerificationAuditDto } from './dto/submit-verification-audit.dto';
import { RequestReauditDto } from './dto/request-reaudit.dto';
import { RecordCommitteeDecisionDto } from './dto/record-committee-decision.dto';
import { InitiateCycleDto } from './dto/initiate-cycle.dto';

const uploadEvidenceOptions = {
   storage: diskStorage({
      destination: (req: any, _file: any, callback: any) => {
         const type = req.query?.type || 'evidence';
         let folder = 'evidence';
         if (type === 'self-audit') folder = 'self-audit';
         else if (type === 'verification' || type === 'verification-audit') folder = 'verification';
         else if (type === 'rtp') folder = 'rtp';
         else if (type === 'committee') folder = 'committee';
         else if (type === 'sc') folder = 'sc';

         const uploadDir = join(process.cwd(), 'uploads', 'star', folder);
         mkdirSync(uploadDir, { recursive: true });
         callback(null, uploadDir);
      },
      filename: (_req: any, file: any, callback: any) => {
         const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
         callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
      },
   }),
};

@Controller('star')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class StarController {
   constructor(
      private readonly starService: StarService,
      private readonly storageService: StorageService,
   ) {}

   @Get('labs')
   async getUserLabs(@Req() req: any, @Query('year') year?: string) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
      return this.starService.getUserLabs(req.user, cycleYear);
   }

   @Get('monitoring-overview')
   @Roles('SUPER_ADMIN', 'PTJ_ADMIN')
   async getMonitoringOverview(@Req() req: any, @Query('year') year?: string) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
      return this.starService.getMonitoringOverview(req.user, cycleYear);
   }

   @Get('safety-compliance/:labId')
   async getSafetyComplianceOverview(
      @Req() req: any,
      @Param('labId') labId: string,
      @Query('year') year?: string
   ) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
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
      @Param('labId') labId: string,
      @Query('year') year?: string
   ) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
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
      @Param('labId') labId: string,
      @Query('year') year?: string
   ) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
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
      @Param('labId') labId: string,
      @Query('year') year?: string
   ) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
      return this.starService.getAuditHistory(req.user, labId, cycleYear);
   }

   @Get('labs/:labId/staff')
   async getLabStaff(@Req() req: any, @Param('labId') labId: string) {
      return this.starService.getLabStaff(req.user, labId);
   }

   @Get('labs/:labId/rtps')
   async getCycleRtps(
      @Req() req: any,
      @Param('labId') labId: string,
      @Query('year') year?: string,
      @Query('source') source?: string,
      @Query('status') status?: string
   ) {
      const cycleYear = year ? parseInt(year, 10) : undefined;
      return this.starService.getCycleRtps(req.user, labId, cycleYear, source, status);
   }

   @Put('rtp/:rtpId/plan')
   async updateRtpPlan(
      @Param('rtpId') rtpId: string,
      @Req() req: any,
      @Body() body: SaveRtpPlanDto
   ) {
      return this.starService.updateRtpPlan(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/complete')
   async completeRtp(
      @Param('rtpId') rtpId: string,
      @Req() req: any,
      @Body() body: CompleteRtpDto
   ) {
      return this.starService.completeRtp(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/verify')
   @Roles('SUPER_ADMIN')
   async verifyRtp(
      @Param('rtpId') rtpId: string,
      @Req() req: any,
      @Body() body: VerifyRtpDto
   ) {
      return this.starService.verifyRtp(rtpId, req.user, body);
   }

   @Put('rtp/:rtpId/request-revision')
   @Roles('SUPER_ADMIN')
   async requestRtpRevision(
      @Param('rtpId') rtpId: string,
      @Req() req: any,
      @Body() body: RequestRtpRevisionDto
   ) {
      return this.starService.requestRtpRevision(rtpId, req.user, body);
   }

   @Get('labs/:labId/eligible-auditors')
   @Roles('SUPER_ADMIN')
   async getEligibleAuditors(@Req() req: any, @Param('labId') labId: string) {
      return this.starService.getEligibleAuditors(req.user, labId);
   }

   @Post('labs/:labId/assign-auditor')
   @Roles('SUPER_ADMIN')
   async assignVerificationAuditor(
      @Req() req: any,
      @Param('labId') labId: string,
      @Body() body: AssignAuditorDto
   ) {
      return this.starService.assignVerificationAuditor(req.user, labId, body);
   }

   @Post('labs/:labId/initiate-cycle')
   async initiateAuditCycle(
      @Req() req: any,
      @Param('labId') labId: string,
      @Body() body: InitiateCycleDto
   ) {
      return this.starService.initiateAuditCycle(req.user, labId, body.year);
   }

   @Get('labs/:labId/history')
   async getLabCycleHistory(@Req() req: any, @Param('labId') labId: string) {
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
      if (!fileUrl.includes('uploads/star/')) {
         throw new BadRequestException({ code: 'invalid_file_path' });
      }
      this.storageService.deleteFile(fileUrl);
      return { success: true };
   }
}
