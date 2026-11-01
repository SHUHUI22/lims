import {
   Injectable,
   NotFoundException,
   BadRequestException,
   ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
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
import { AuditStage, CommitteeDecisionOutcome, StarRtpStatus, StarAuditStatus } from '@prisma/client';

const DEFAULT_SC_ITEMS = [
   {
      sc_code: 'SC_01',
      sc_item: 'Tidak memakai Alat Pelindung Diri (PPE) yang lengkap mengikut aktiviti kerja selamat.',
      sc_item_en: 'Failure to wear complete Personal Protective Equipment (PPE) according to safe work activities.',
   },
   {
      sc_code: 'SC_02',
      sc_item: 'Merokok di kawasan Universiti',
      sc_item_en: 'Smoking within University premises.',
   },
   {
      sc_code: 'SC_03',
      sc_item: 'Menutup dan menghalang alat pencegah kebakaran seperti pili bomba, tangga kecemasan, dan laluan kecemasan BOMBA.',
      sc_item_en: 'Obstructing fire prevention equipment such as fire hydrants, emergency stairs, and BOMBA emergency routes.',
   },
   {
      sc_code: 'SC_04',
      sc_item: 'Melakukan pembakaran terbuka di kawasan Universiti.',
      sc_item_en: 'Conducting open burning within University premises.',
   },
   {
      sc_code: 'SC_05',
      sc_item: 'Bergurau (horseplay) di tempat kerja yang boleh mengundang kepada kemalangan.',
      sc_item_en: 'Engaging in horseplay/rough play in the workplace that could lead to accidents.',
   },
   {
      sc_code: 'SC_06',
      sc_item: 'Menjalankan kerja tanpa mematuhi prosedur kerja selamat (safe work Procedure).',
      sc_item_en: 'Performing work without complying with Safe Work Procedures (SWP).',
   },
   {
      sc_code: 'SC_07',
      sc_item: 'Tidak melaksanakan housekeeping yang mengundang kepada tempat kerja tidak selamat.',
      sc_item_en: 'Failing to carry out housekeeping leading to an unsafe workplace.',
   },
   {
      sc_code: 'SC_08',
      sc_item: 'Mengoperasi peralatan/jentera tanpa kelulusan dan sijil yang sah.',
      sc_item_en: 'Operating equipment/machinery without valid approval and certification.',
   },
   {
      sc_code: 'SC_09',
      sc_item: 'Menanggalkan atau mengubah peralatan pelindung keselamatan pada sesuatu peralatan/jentera.',
      sc_item_en: 'Removing or modifying safety protective devices on equipment/machinery.',
   },
   {
      sc_code: 'SC_10',
      sc_item: 'Menggunakan peralatan/kelengkapan yang telah rosak dan dalam keadaan yang tidak selamat.',
      sc_item_en: 'Using damaged and unsafe equipment/tools.',
   },
   {
      sc_code: 'SC_11',
      sc_item: 'Gagal memberi amaran atau peringatan kepada staf/pelajar mengenai kejadian bahaya yang mungkin berlaku disebabkan aktiviti kerja.',
      sc_item_en: 'Failing to provide warnings or notices to staff/students regarding potential hazards arising from work activities.',
   },
   {
      sc_code: 'SC_12',
      sc_item: 'Melaksanakan sesuatu kerja tanpa permit yang sah (seperti Permit to Work (PTW), Hot Work Permit, Confined Space Permit dan Working at Height Permit).',
      sc_item_en: 'Executing work without a valid permit (such as Permit to Work (PTW), Hot Work Permit, Confined Space Permit, and Working at Height Permit).',
   },
   {
      sc_code: 'SC_13',
      sc_item: 'Menjalankan sesuatu kerja ataupun aktiviti yang boleh ditafsirkan sebagai merbahaya dan mengundang bahaya terhadap orang lain.',
      sc_item_en: 'Carrying out work or activities that can be construed as dangerous and posing hazard to others.',
   },
   {
      sc_code: 'SC_14',
      sc_item: 'Ketakakuran kepada pematuhan Akta Makanan 1983. (seperti Sijil Latihan Pengendali Makanan (SLPM) dan tidak mematuhi etika pemakaian yang ditetapkan dan sebagainya)',
      sc_item_en: 'Non-compliance with the Food Act 1983 (such as Food Handler Training Certificate (SLPM), non-compliance with designated dress code, etc.).',
   },
   {
      sc_code: 'SC_15',
      sc_item: 'Kesalahan-kesalahan lain yang berkaitan dengan pematuhan kepada akta dan peraturan KKP dan Alam Sekitar.',
      sc_item_en: 'Other violations related to compliance with OSH and Environmental acts and regulations.',
   },
];

@Injectable()
export class StarService {
   constructor(
      private prisma: PrismaService,
      private storageService: StorageService,
   ) { }

   /**
    * Safely delete single file, array of files/objects, JSON string, or comma-separated URLs from storage disk.
    */
   private deleteFileOrUrls(urlOrArray: any): void {
      if (!urlOrArray) return;
      if (typeof urlOrArray === 'string') {
         let parsed = urlOrArray.trim();
         if (parsed.startsWith('[') || parsed.startsWith('{')) {
            try {
               parsed = JSON.parse(parsed);
            } catch {
               parsed = urlOrArray.trim();
            }
         }
         if (Array.isArray(parsed)) {
            for (const item of parsed) {
               this.deleteFileOrUrls(item);
            }
            return;
         }
         if (typeof parsed === 'string' && parsed.includes(',')) {
            for (const u of parsed.split(',')) {
               if (u.trim()) {
                  this.deleteFileOrUrls(u.trim());
               }
            }
            return;
         }
         if (typeof parsed === 'string' && parsed && parsed.includes('uploads/')) {
            this.storageService.deleteFile(parsed);
         }
      } else if (Array.isArray(urlOrArray)) {
         for (const item of urlOrArray) {
            this.deleteFileOrUrls(item);
         }
      } else if (typeof urlOrArray === 'object') {
         if (urlOrArray.file_url) {
            this.deleteFileOrUrls(urlOrArray.file_url);
         } else if (urlOrArray.url) {
            this.deleteFileOrUrls(urlOrArray.url);
         }
      }
   }

   /**
    * Helper to format RTP with all statement and user metadata
    */
   private formatRtp(rtp: any, scItem?: any, scResponse?: any) {
      if (!rtp) return null;
      const isSelfAudit = Boolean(rtp.audit_response_id);
      const item = scItem || rtp.sc_response?.sc_item || rtp.audit_response?.checklist_item || null;
      const resp = scResponse || rtp.sc_response || rtp.audit_response || null;
      return {
         rtp_id: rtp.rtp_id,
         audit_cycle_id: rtp.audit_cycle_id,
         source: isSelfAudit ? 'SELF_AUDIT' : 'SAFETY_COMPLIANCE',
         is_flagged_by_rfac: !isSelfAudit && Boolean(
            resp?.is_flagged_by_rfac ||
            resp?.remark?.includes('Flagged as violation by RFaC') ||
            rtp.sc_response?.remark?.includes('Flagged as violation by RFaC')
         ),
         sc_response_id: rtp.sc_response_id || null,
         audit_response_id: rtp.audit_response_id || null,
         statement_code: isSelfAudit ? item?.item_number || 'SA' : item?.sc_code || 'SC',
         statement_text: isSelfAudit ? item?.checklist_item || '' : item?.sc_item || '',
         statement_text_en: isSelfAudit ? item?.checklist_item || '' : item?.sc_item_en || '',
         violation_remark: resp?.remark || rtp.sc_response?.remark || rtp.audit_response?.remark || rtp.violation_remark || '',
         issue_description: rtp.issue_description || null,
         corrective_action: rtp.corrective_action || '',
         responsible_user_id: rtp.responsible_user_id || null,
         responsible_user_name: rtp.responsible_user?.full_name || '',
         responsible_user: rtp.responsible_user || null,
         target_date: rtp.target_date ? (typeof rtp.target_date === 'string' ? rtp.target_date : rtp.target_date.toISOString()) : null,
         completion_date: rtp.completion_date ? (typeof rtp.completion_date === 'string' ? rtp.completion_date : rtp.completion_date.toISOString()) : null,
         fix_evidence_url: rtp.fix_evidence_url || null,
         completion_remark: rtp.completion_remark || '',
         status: rtp.status,
         revision_remark: rtp.revision_remark || '',
         revision_requested_at: rtp.revision_requested_at ? (typeof rtp.revision_requested_at === 'string' ? rtp.revision_requested_at : rtp.revision_requested_at.toISOString()) : null,
         revision_requested_by: rtp.revision_requested_by || null,
         revision_requester_name: rtp.revision_requester?.full_name || '',
         revision_requester: rtp.revision_requester || null,
         verified_by: rtp.verified_by || null,
         verified_by_name: rtp.verifier?.full_name || '',
         verified_by_email: rtp.verifier?.email || '',
         verifier: rtp.verifier || null,
         verified_at: rtp.verified_at ? (typeof rtp.verified_at === 'string' ? rtp.verified_at : rtp.verified_at.toISOString()) : null,
         verification_remark: rtp.verification_remark || '',
         created_at: rtp.created_at ? (typeof rtp.created_at === 'string' ? rtp.created_at : rtp.created_at.toISOString()) : undefined,
         updated_at: rtp.updated_at ? (typeof rtp.updated_at === 'string' ? rtp.updated_at : rtp.updated_at.toISOString()) : undefined,
         sc_response: rtp.sc_response || undefined,
         audit_response: rtp.audit_response || undefined,
      };
   }

   /**
    * Seed master SC items if not already present
    */
   async ensureScMasterItems() {
      const count = await this.prisma.starSafetyComplianceItem.count();
      if (count < 15) {
         for (const item of DEFAULT_SC_ITEMS) {
            await this.prisma.starSafetyComplianceItem.upsert({
               where: { sc_code: item.sc_code },
               update: {
                  sc_item: item.sc_item,
                  sc_item_en: item.sc_item_en,
               },
               create: {
                  sc_code: item.sc_code,
                  sc_item: item.sc_item,
                  sc_item_en: item.sc_item_en,
               },
            });
         }
      }
   }

   /**
    * Validate that the current user has permission to view/manage STAR for a specific lab
    */
   async validateUserLabAccess(user: any, labId: string) {
      if (user.role === 'SUPER_ADMIN') {
         return true;
      }

      if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
         });
         if (internalUser?.faculty_id) {
            const lab = await this.prisma.laboratory.findUnique({
               where: { lab_id: labId },
               select: { faculty_id: true },
            });
            if (lab && lab.faculty_id !== internalUser.faculty_id) {
               throw new ForbiddenException(
                  'Access denied: You can only manage STAR for laboratories in your PTJ/Faculty.'
               );
            }
         }
         return true;
      }

      // Lab Admin / Lab PIC / Staff: Strictly ONLY their assigned lab(s) or labs they are appointed to audit
      const assignment = await this.prisma.labAdmin.findUnique({
         where: {
            lab_id_user_id: {
               lab_id: labId,
               user_id: user.user_id,
            },
         },
      });

      if (assignment) {
         return true;
      }

      // Check if user is appointed as the auditor for this laboratory or submitted past attempt findings
      const isAppointedAuditor = await this.prisma.starAudit.findFirst({
         where: {
            assigned_auditor_id: user.user_id,
            audit_cycle: {
               lab_id: labId,
            },
         },
      });

      if (isAppointedAuditor) {
         return true;
      }

      const isPastAuditor = await this.prisma.starAuditHistory.findFirst({
         where: {
            submitted_by: user.user_id,
            audit_cycle: {
               lab_id: labId,
            },
         },
      });

      if (isPastAuditor) {
         return true;
      }

      throw new ForbiddenException(
         'Access denied: You can only manage or audit STAR for your assigned laboratory.'
      );
   }

   /**
    * Get laboratories accessible to the current user with their active audit cycle status.
    * Lab PIC / Lab Admin only sees their specifically assigned laboratories.
    */
   async getUserLabs(user: any, year?: number) {
      const currentYear = new Date().getFullYear();
      const targetYear = year || currentYear;

      let labs: any[] = [];

      if (user.role === 'SUPER_ADMIN') {
         labs = await this.prisma.laboratory.findMany({
            include: {
               faculty: true,
               department: true,
               audit_cycles: {
                  where: { cycle_year: targetYear },
                  include: {
                     audits: true,
                     rtps: true,
                     sc_responses: true,
                     committee_decision: {
                        include: { recorder: { select: { user_id: true, full_name: true, email: true } } },
                     },
                     reaudit_requester: {
                        select: { user_id: true, full_name: true, email: true },
                     },
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });
      } else if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
         });

         const whereClause: any = {};
         if (internalUser?.faculty_id) {
            whereClause.faculty_id = internalUser.faculty_id;
         } else if (internalUser?.department_id) {
            whereClause.department_id = internalUser.department_id;
         }

         labs = await this.prisma.laboratory.findMany({
            where: whereClause,
            include: {
               faculty: true,
               department: true,
               audit_cycles: {
                  where: { cycle_year: targetYear },
                  include: {
                     audits: true,
                     rtps: true,
                     sc_responses: true,
                     committee_decision: {
                        include: { recorder: { select: { user_id: true, full_name: true, email: true } } },
                     },
                     reaudit_requester: {
                        select: { user_id: true, full_name: true, email: true },
                     },
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });
      } else {
         // Lab PIC / Lab Admin: ONLY laboratories where they are assigned as LabAdmin
         const adminRecords = await this.prisma.labAdmin.findMany({
            where: { user_id: user.user_id },
            select: { lab_id: true },
         });
         const labIds = adminRecords.map((r) => r.lab_id);

         if (labIds.length === 0) {
            return [];
         }

         labs = await this.prisma.laboratory.findMany({
            where: {
               lab_id: { in: labIds },
            },
            include: {
               faculty: true,
               department: true,
               audit_cycles: {
                  where: { cycle_year: targetYear },
                  include: {
                     audits: true,
                     rtps: true,
                     sc_responses: true,
                     committee_decision: {
                        include: { recorder: { select: { user_id: true, full_name: true, email: true } } },
                     },
                     reaudit_requester: {
                        select: { user_id: true, full_name: true, email: true },
                     },
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });
      }

      const allLabIds = labs.map((l) => l.lab_id);
      const allCycles = allLabIds.length > 0
         ? await this.prisma.labAuditCycle.findMany({
              where: { lab_id: { in: allLabIds } },
              select: {
                 lab_id: true,
                 cycle_year: true,
                 completed_at: true,
                 current_stage: true,
                 committee_decision: {
                    select: {
                       awarded_star: true,
                       decision: true,
                       valid_from: true,
                       valid_until: true,
                    },
                 },
              },
              orderBy: { cycle_year: 'desc' },
           })
         : [];

      return labs.map((lab) => {
         const activeCycle = lab.audit_cycles?.[0] || null;
         const audits = activeCycle?.audits || [];
         const selfAudit = audits.find((a) => a.stage === AuditStage.SELF_AUDIT) || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const verificationAudit = audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT) || null;
         const isVerificationSubmitted = verificationAudit?.status === StarAuditStatus.SUBMITTED;

         const isScSubmitted = Boolean(
            activeCycle?.sc_submitted_at ||
            (activeCycle?.is_sc_pass && activeCycle?.sc_passed_at) ||
            (activeCycle && activeCycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
         );
         const unverifiedScRtps = (activeCycle?.rtps || []).filter(
            (r: any) => r.sc_response_id && r.status !== StarRtpStatus.VERIFIED
         );
         const hasUnverifiedScRtps = unverifiedScRtps.length > 0;
         const isScActuallyPassed = isScSubmitted && !hasUnverifiedScRtps && Boolean(
            activeCycle?.is_sc_pass
         );

         const labCycles = allCycles.filter((c) => c.lab_id === lab.lab_id);

         if (activeCycle) {
            if (hasUnverifiedScRtps && activeCycle.is_sc_pass) {
               void this.prisma.labAuditCycle.update({
                  where: { audit_cycle_id: activeCycle.audit_cycle_id },
                  data: {
                     is_sc_pass: false,
                     current_stage:
                        !isSelfAuditSubmitted && activeCycle.current_stage === AuditStage.SELF_AUDIT
                           ? AuditStage.SAFETY_COMPLIANCE
                           : activeCycle.current_stage,
                  },
               }).catch(() => {});
            } else if (isScSubmitted && !hasUnverifiedScRtps && !activeCycle.is_sc_pass && (activeCycle?.sc_responses?.length || 0) >= 15) {
               void this.prisma.labAuditCycle.update({
                  where: { audit_cycle_id: activeCycle.audit_cycle_id },
                  data: {
                     is_sc_pass: true,
                     sc_passed_at: activeCycle.sc_passed_at || new Date(),
                     current_stage:
                        activeCycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                           ? AuditStage.SELF_AUDIT
                           : activeCycle.current_stage,
                  },
               }).catch(() => {});
            }
         }

         return {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty: lab.faculty?.faculty_name || '',
            department: lab.department?.department_name || '',
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
            cycle_year: targetYear,
            available_cycles: labCycles,
            current_stage:
               hasUnverifiedScRtps && !isSelfAuditSubmitted && activeCycle?.current_stage === AuditStage.SELF_AUDIT
                  ? AuditStage.SAFETY_COMPLIANCE
                  : (activeCycle?.current_stage || ('NOT_STARTED' as any)),
            is_sc_pass: isScActuallyPassed,
            sc_submitted_at: activeCycle?.sc_submitted_at || (isScActuallyPassed ? activeCycle?.sc_passed_at : null),
            sc_passed_at: activeCycle?.sc_passed_at || (isScActuallyPassed ? new Date() : null),
            is_sc_submitted: isScSubmitted,
            audit_cycle_id: activeCycle?.audit_cycle_id || null,
            is_self_audit_submitted: isSelfAuditSubmitted,
            is_verification_submitted: isVerificationSubmitted,
            completed_at: activeCycle?.completed_at || null,
            committee_decision: activeCycle?.committee_decision || null,
            assigned_auditor_id: verificationAudit?.assigned_auditor_id || selfAudit?.assigned_auditor_id || null,
            current_attempt: activeCycle?.current_attempt || 1,
            reaudit_reason: activeCycle?.reaudit_reason || null,
            reaudit_requested_at: activeCycle?.reaudit_requested_at || null,
            reaudit_stage: activeCycle?.reaudit_stage || null,
            reaudit_requested_by: activeCycle?.reaudit_requested_by || null,
            reaudit_requester_name: activeCycle?.reaudit_requester?.full_name || null,
         };
      });
   }

   /**
    * Get overall STAR accreditation monitoring data across all laboratories (Super Admin & PTJ Admin)
    */
   async getMonitoringOverview(user: any, year?: number) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'PTJ_ADMIN') {
         throw new ForbiddenException('Monitoring view is restricted to Super Admin and PTJ Admin.');
      }

      const cycleYear = year || new Date().getFullYear();

      const whereClause: any = {};
      if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
         });
         if (internalUser?.faculty_id) {
            whereClause.faculty_id = internalUser.faculty_id;
         } else if (internalUser?.department_id) {
            whereClause.department_id = internalUser.department_id;
         }
      }

      const labs = await this.prisma.laboratory.findMany({
         where: whereClause,
         include: {
            faculty: true,
            department: true,
            audit_cycles: {
               where: { cycle_year: cycleYear },
               include: {
                  rtps: true,
                  sc_responses: true,
                  committee_decision: true,
                  audits: {
                     include: {
                        element_scores: true,
                     },
                  },
               },
            },
         },
         orderBy: { lab_name: 'asc' },
      });

      // Also get past cycles for past ratings
      const allPastCycles = await this.prisma.labAuditCycle.findMany({
         where: {
            lab_id: { in: labs.map((l) => l.lab_id) },
            cycle_year: { lt: cycleYear },
         },
         include: { committee_decision: true },
         orderBy: { cycle_year: 'desc' },
      });

      const now = new Date();
      const isValidAwardedDecision = (decision: any) => Boolean(
         decision &&
         decision.valid_from &&
         decision.valid_until &&
         new Date(decision.valid_from) <= now &&
         new Date(decision.valid_until) >= now
      );

      const pastCycleMap = new Map<string, any>();
      const expiredPastCycleMap = new Map<string, any>();
      for (const pc of allPastCycles) {
         const isCompleted = Boolean(pc.committee_decision) && Boolean(pc.completed_at);
         const decision = pc.committee_decision;
         if (!pastCycleMap.has(pc.lab_id) && isCompleted && decision && isValidAwardedDecision(decision)) {
            const rating = Number(decision.awarded_star);
            pastCycleMap.set(pc.lab_id, {
               cycle_year: pc.cycle_year,
               star_rating: rating,
               star_tier:
                  rating === 6
                     ? '6 Stars (90-100%)'
                     : rating === 5
                        ? '5 Stars (80-89%)'
                        : rating === 4
                           ? '4 Stars (70-79%)'
                           : rating === 3
                              ? '3 Stars (60-69%)'
                              : '1-2 Stars (< 60%)',
               valid_until: decision.valid_until,
            });
         } else if (
            !pastCycleMap.has(pc.lab_id) &&
            !expiredPastCycleMap.has(pc.lab_id) &&
            isCompleted &&
            decision &&
            !isValidAwardedDecision(decision)
         ) {
            const rating = Number(decision.awarded_star);
            expiredPastCycleMap.set(pc.lab_id, {
               cycle_year: pc.cycle_year,
               star_rating: rating,
               star_tier:
                  rating === 6
                     ? '6 Stars (90-100%)'
                     : rating === 5
                        ? '5 Stars (80-89%)'
                        : rating === 4
                           ? '4 Stars (70-79%)'
                           : rating === 3
                              ? '3 Stars (60-69%)'
                              : '1-2 Stars (< 60%)',
               valid_until: decision.valid_until,
            });
         }
      }

      // Summary KPIs
      let totalLabs = labs.length;
      let scPassedCount = 0;
      let totalRtps = 0;
      let openRtps = 0;
      let completedRtps = 0;
      let verifiedRtps = 0;
      let verificationQueueCount = 0;

      const stageBreakdown = {
         stage_1_safety_compliance: 0,
         stage_2_self_audit: 0,
         stage_3_verification_audit: 0,
         stage_4_committee_endorsement: 0,
      };

      const labRows = labs.map((lab) => {
         const activeCycle = lab.audit_cycles?.[0] || null;
         const audits = activeCycle?.audits || [];
         const selfAudit = audits.find((a) => a.stage === AuditStage.SELF_AUDIT) || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const verificationAudit = audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT) || null;
         const isVerificationSubmitted = verificationAudit?.status === StarAuditStatus.SUBMITTED;

         const isScSubmitted = Boolean(
            activeCycle?.sc_submitted_at ||
            (activeCycle?.is_sc_pass && activeCycle?.sc_passed_at) ||
            (activeCycle && activeCycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
         );
         const unverifiedScRtps = (activeCycle?.rtps || []).filter(
            (r: any) => r.sc_response_id && r.status !== StarRtpStatus.VERIFIED
         );
         const hasUnverifiedScRtps = unverifiedScRtps.length > 0;
         const isScPass = isScSubmitted && !hasUnverifiedScRtps && Boolean(
            activeCycle?.is_sc_pass
         );
         const currentStage =
            hasUnverifiedScRtps && !isSelfAuditSubmitted && activeCycle?.current_stage === AuditStage.SELF_AUDIT
               ? AuditStage.SAFETY_COMPLIANCE
               : (activeCycle?.current_stage || AuditStage.SAFETY_COMPLIANCE);

         if (isScPass) {
            scPassedCount++;
         }

         if (activeCycle) {
            if (currentStage === AuditStage.SAFETY_COMPLIANCE) stageBreakdown.stage_1_safety_compliance++;
            else if (currentStage === AuditStage.SELF_AUDIT) stageBreakdown.stage_2_self_audit++;
            else if (currentStage === AuditStage.VERIFICATION_AUDIT) stageBreakdown.stage_3_verification_audit++;
            else if (currentStage === AuditStage.COMMITTEE_DECISION) stageBreakdown.stage_4_committee_endorsement++;
         }

         const rtps = activeCycle?.rtps || [];
         const scResponses = activeCycle?.sc_responses || [];
         const labRtpTotal = rtps.length;
         const labRtpOpen = rtps.filter((r) => r.status === StarRtpStatus.OPEN).length;
         const labRtpCompleted = rtps.filter((r) => r.status === StarRtpStatus.COMPLETED).length;
         const labRtpVerified = rtps.filter((r) => r.status === StarRtpStatus.VERIFIED).length;

         // An RTP is only ready for RFaC verification if the corresponding stage has been submitted by the lab
         const completedRtpsAwaitingVerify = rtps.filter((r) => {
            if (r.status !== StarRtpStatus.COMPLETED) return false;
            if (r.sc_response_id) {
               return isScSubmitted;
            }
            if (r.audit_response_id) {
               return isSelfAuditSubmitted;
            }
            return isScSubmitted || isSelfAuditSubmitted;
         });
         const hasCompletedAwaitingVerify = completedRtpsAwaitingVerify.length > 0;

         totalRtps += labRtpTotal;
         openRtps += labRtpOpen;
         completedRtps += labRtpCompleted;
         verifiedRtps += labRtpVerified;

         if (hasCompletedAwaitingVerify) {
            verificationQueueCount++;
         }

         const violationsCount = scResponses.filter((r) => r.is_violate).length;

         return {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_id: lab.faculty_id,
            faculty_name: lab.faculty?.faculty_name || '',
            department_id: lab.department_id,
            department_name: lab.department?.department_name || '',
            audit_cycle_id: activeCycle?.audit_cycle_id || null,
            cycle_year: cycleYear,
            current_stage: currentStage,
            is_sc_pass: isScPass,
            sc_submitted_at: activeCycle?.sc_submitted_at || (isScPass ? activeCycle?.sc_passed_at : null),
            sc_passed_at: activeCycle?.sc_passed_at || null,
            is_sc_submitted: isScSubmitted,
            current_attempt: activeCycle?.current_attempt || 1,
            attempt: activeCycle?.current_attempt || 1,
            reaudit_reason: activeCycle?.reaudit_reason || null,
            reaudit_requested_at: activeCycle?.reaudit_requested_at || null,
            reaudit_stage: activeCycle?.reaudit_stage || null,
            is_self_audit_submitted: isSelfAuditSubmitted,
            is_verification_submitted: isVerificationSubmitted,
            completed_at: activeCycle?.completed_at || null,
            committee_decision: activeCycle?.committee_decision || null,
            sc_stats: {
               total_answered: scResponses.length,
               violations_count: violationsCount,
               clean_pass: isScPass && violationsCount === 0,
               resolved_via_rtp: isScPass && violationsCount > 0,
            },
            self_audit_stats: {
               has_audit: Boolean(selfAudit),
               status: selfAudit?.status || (isScPass ? 'IN_PROGRESS' : 'NOT_STARTED'),
               is_submitted: isSelfAuditSubmitted,
               submitted_at: selfAudit?.submitted_at || null,
               assigned_auditor_id: selfAudit?.assigned_auditor_id || null,
            },
            verification_stats: {
               has_audit: Boolean(verificationAudit),
               status: verificationAudit?.status || 'NOT_STARTED',
               is_verified: isVerificationSubmitted,
               assigned_auditor_id: verificationAudit?.assigned_auditor_id || null,
            },
            rtp_stats: {
               total: labRtpTotal,
               open: labRtpOpen,
               completed: labRtpCompleted,
               verified: labRtpVerified,
               needs_verification: hasCompletedAwaitingVerify,
            },
            latest_past_achievement: pastCycleMap.get(lab.lab_id) || null,
            expired_past_achievement:
               activeCycle?.committee_decision && activeCycle?.completed_at && !isValidAwardedDecision(activeCycle.committee_decision)
                  ? {
                       cycle_year: activeCycle.cycle_year,
                       star_rating: Number(activeCycle.committee_decision.awarded_star),
                       star_tier:
                          Number(activeCycle.committee_decision.awarded_star) === 6
                             ? '6 Stars (90-100%)'
                             : Number(activeCycle.committee_decision.awarded_star) === 5
                                ? '5 Stars (80-89%)'
                                : Number(activeCycle.committee_decision.awarded_star) === 4
                                   ? '4 Stars (70-79%)'
                                   : Number(activeCycle.committee_decision.awarded_star) === 3
                                      ? '3 Stars (60-69%)'
                                      : '1-2 Stars (< 60%)',
                       valid_until: activeCycle.committee_decision.valid_until,
                    }
                  : expiredPastCycleMap.get(lab.lab_id) || null,
         };
      });

      // Stage sub-counts
      const stage1Compliant = scPassedCount;
      let stage1NotStarted = 0;
      let stage1InProgress = 0;

      let stage2Submitted = 0;
      let stage2InProgress = 0;
      let stage2ReadyToAssign = 0;

      let stage3Verified = 0;
      let stage3Pending = 0;

      let stage4Pending = 0;
      let stage4Endorsed = 0;

      for (const lab of labRows) {
         if (!lab.is_sc_pass) {
            if (!lab.audit_cycle_id || lab.sc_stats.total_answered === 0) {
               stage1NotStarted++;
            } else {
               stage1InProgress++;
            }
         } else {
            // Lab passed SC -> unlocked / in Stage 2+
            if (lab.self_audit_stats?.is_submitted) {
               stage2Submitted++;
               const allRtpsVerified = lab.rtp_stats.total === lab.rtp_stats.verified;
               const noAuditorAssigned =
                  !lab.verification_stats?.assigned_auditor_id &&
                  !lab.self_audit_stats?.assigned_auditor_id;
               const notCompleted = !(lab.completed_at && lab.committee_decision);
               if (allRtpsVerified && noAuditorAssigned && notCompleted) {
                  stage2ReadyToAssign++;
               }
            } else {
               stage2InProgress++;
            }

            if (lab.current_stage === AuditStage.VERIFICATION_AUDIT || lab.current_stage === AuditStage.COMMITTEE_DECISION) {
               if (lab.verification_stats?.is_verified) {
                  stage3Verified++;
               } else {
                  stage3Pending++;
               }
            }

            if (lab.current_stage === AuditStage.COMMITTEE_DECISION && !lab.committee_decision) {
               stage4Pending++;
            } else if (lab.committee_decision) {
               stage4Endorsed++;
            }
         }
      }

      // Star Tier Distribution (1 to 6 Stars)
      const starDistribution = {
         six_star: 0,
         five_star: 0,
         four_star: 0,
         three_star: 0,
         two_star: 0,
         one_star: 0,
         in_progress: 0,
      };

      for (const lab of labRows) {
         const decision = lab.committee_decision;
         const rating = lab.completed_at && decision && isValidAwardedDecision(decision)
            ? Number(decision.awarded_star)
            : lab.latest_past_achievement?.star_rating;
         const ratingBucket = typeof rating === 'number' && Number.isFinite(rating)
            ? Math.floor(rating)
            : null;
         if (ratingBucket === 6) {
            starDistribution.six_star++;
         } else if (ratingBucket === 5) {
            starDistribution.five_star++;
         } else if (ratingBucket === 4) {
            starDistribution.four_star++;
         } else if (ratingBucket === 3) {
            starDistribution.three_star++;
         } else if (ratingBucket === 2) {
            starDistribution.two_star++;
         } else if (ratingBucket === 1) {
            starDistribution.one_star++;
         } else {
            starDistribution.in_progress++;
         }
      }

      // Extract unique faculties for filters
      const facultyMap = new Map<string, string>();
      for (const lab of labs) {
         if (lab.faculty?.faculty_id && lab.faculty?.faculty_name) {
            facultyMap.set(lab.faculty.faculty_id, lab.faculty.faculty_name);
         }
      }
      const faculties = Array.from(facultyMap.entries()).map(([id, name]) => ({
         faculty_id: id,
         faculty_name: name,
      }));

      return {
         cycle_year: cycleYear,
         summary: {
            total_labs: totalLabs,
            sc_passed_count: scPassedCount,
            sc_pass_rate: totalLabs > 0 ? Math.round((scPassedCount / totalLabs) * 100) : 0,
            verification_queue_count: verificationQueueCount,
            rtp_summary: {
               total: totalRtps,
               open: openRtps,
               completed: completedRtps,
               verified: verifiedRtps,
            },
            stage_breakdown: stageBreakdown,
            stage_details: {
               stage_1: {
                  total: stage1InProgress + stage1Compliant,
                  compliant: stage1Compliant,
                  in_progress: stage1InProgress,
               },
               stage_2: {
                  total: stage2Submitted + stage2InProgress,
                  submitted: stage2Submitted,
                  ready_to_assign: stage2ReadyToAssign,
                  in_progress: stage2InProgress,
               },
               stage_3: {
                  total: stage3Verified + stage3Pending,
                  verified: stage3Verified,
                  pending: stage3Pending,
               },
               stage_4: {
                  total: stage4Pending + stage4Endorsed,
                  pending: stage4Pending,
                  endorsed: stage4Endorsed,
               },
            },
            star_distribution: starDistribution,
         },
         faculties,
         labs: labRows,
      };
   }

   /**
    * Initiate a new audit cycle for a lab (1st audit or renewal after expiry)
    */
   async initiateAuditCycle(user: any, labId: string, year?: number) {
      await this.validateUserLabAccess(user, labId);
      const targetYear = year || new Date().getFullYear();
      const cycle = await this.getOrCreateAuditCycle(labId, targetYear);
      return { success: true, cycle };
   }

   /**
    * Find or create cycle for a lab and year
    */
   async getOrCreateAuditCycle(labId: string, year?: number) {

      const cycleYear = year || new Date().getFullYear();

      let cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: cycleYear,
            },
         },
      });

      if (!cycle) {
         cycle = await this.prisma.labAuditCycle.create({
            data: {
               lab_id: labId,
               cycle_year: cycleYear,
               current_stage: AuditStage.SAFETY_COMPLIANCE,
               is_sc_pass: false,
            },
         });
      }

      return cycle;
   }

   /**
    * Get Safety Compliance overview for a lab (Read-only, does not create LabAuditCycle)
    */
   async getSafetyComplianceOverview(user: any, labId: string, year?: number) {
      await this.validateUserLabAccess(user, labId);
      await this.ensureScMasterItems();

      const cycleYear = year || new Date().getFullYear();
      const cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: cycleYear,
            },
         },
         include: {
            reaudit_requester: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
               },
            },
         },
      });

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: { faculty: true, department: true },
      });

      if (!lab) {
         throw new NotFoundException(`Laboratory ${labId} not found`);
      }

      const masterItems = await this.prisma.starSafetyComplianceItem.findMany({
         orderBy: { sc_code: 'asc' },
      });

      const existingResponses = cycle
         ? await this.prisma.starSafetyComplianceResponse.findMany({
              where: { audit_cycle_id: cycle.audit_cycle_id },
              include: {
                 sc_item: true,
                 submitter: {
                    select: { user_id: true, full_name: true, role: true },
                 },
                 rtp: {
                    include: {
                       responsible_user: {
                          select: { user_id: true, full_name: true, email: true },
                       },
                       verifier: {
                          select: { user_id: true, full_name: true, email: true },
                       },
                       revision_requester: {
                          select: { user_id: true, full_name: true, email: true },
                       },
                    },
                 },
              },
           })
         : [];

      const responseMap = new Map(existingResponses.map((r) => [r.sc_item_id, r]));

      let violationCount = 0;
      let compliantCount = 0;
      let unansweredCount = 0;

      const itemsWithResponse = masterItems.map((item) => {
         const resp = responseMap.get(item.sc_id);
         if (!resp) {
            unansweredCount++;
            return {
               ...item,
               response: null,
            };
         }

         if (resp.is_violate) {
            violationCount++;
         } else {
            compliantCount++;
         }

         const isFlaggedByRfac = Boolean(
            resp.is_violate &&
            resp.remark?.includes('Flagged as violation by RFaC')
         );

         return {
            ...item,
            response: {
               ...resp,
               is_flagged_by_rfac: isFlaggedByRfac,
               rtp: this.formatRtp(resp.rtp, item, resp),
            },
         };
      });

      // Get all RTPs across all stages (Safety Compliance and Self-Audit) for this cycle
      const allRtps = cycle
         ? await this.prisma.starRtp.findMany({
              where: {
                 audit_cycle_id: cycle.audit_cycle_id,
              },
           })
         : [];

      const rtpSummary = {
         total: allRtps.length,
         open: allRtps.filter((r) => r.status === StarRtpStatus.OPEN).length,
         completed: allRtps.filter((r) => r.status === StarRtpStatus.COMPLETED).length,
         verified: allRtps.filter((r) => r.status === StarRtpStatus.VERIFIED).length,
      };

      const isScSubmitted = Boolean(
         cycle?.sc_submitted_at ||
         (cycle?.is_sc_pass && cycle?.sc_passed_at) ||
         (cycle && cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
      );

      // Check if Self-Audit exists and its submission status
      const selfAudit = cycle
         ? await this.prisma.starAudit.findUnique({
              where: {
                 audit_cycle_id_stage: {
                    audit_cycle_id: cycle.audit_cycle_id,
                    stage: AuditStage.SELF_AUDIT,
                 },
              },
              select: {
                 audit_id: true,
                 stage: true,
                 status: true,
                 submitted_at: true,
              },
           })
         : null;

      const unverifiedScRtps = allRtps.filter((r) => r.sc_response_id && r.status !== StarRtpStatus.VERIFIED);
      const hasUnverifiedScRtps = unverifiedScRtps.length > 0;
      const isScActuallyPassed = isScSubmitted && !hasUnverifiedScRtps && Boolean(
         cycle?.is_sc_pass
      );

      if (cycle) {
         const isSelfAuditAlreadySubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         if (hasUnverifiedScRtps && (cycle.is_sc_pass || (!isSelfAuditAlreadySubmitted && cycle.current_stage === AuditStage.SELF_AUDIT))) {
            const newStage = !isSelfAuditAlreadySubmitted && cycle.current_stage === AuditStage.SELF_AUDIT
               ? AuditStage.SAFETY_COMPLIANCE
               : cycle.current_stage;
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: cycle.audit_cycle_id },
               data: {
                  is_sc_pass: false,
                  current_stage: newStage,
               },
            });
            cycle.is_sc_pass = false;
            cycle.current_stage = newStage;
         } else if (isScSubmitted && !hasUnverifiedScRtps && !cycle.is_sc_pass && existingResponses.length >= masterItems.length) {
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: cycle.audit_cycle_id },
               data: {
                  is_sc_pass: true,
                  sc_passed_at: cycle.sc_passed_at || new Date(),
                  current_stage:
                     cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                        ? AuditStage.SELF_AUDIT
                        : cycle.current_stage,
               },
            });
            cycle.is_sc_pass = true;
            if (cycle.current_stage === AuditStage.SAFETY_COMPLIANCE) {
               cycle.current_stage = AuditStage.SELF_AUDIT;
            }
         }
      }

      // Check if Verification Audit exists and who is assigned
      const verificationAudit = cycle
         ? await this.prisma.starAudit.findUnique({
              where: {
                 audit_cycle_id_stage: {
                    audit_cycle_id: cycle.audit_cycle_id,
                    stage: AuditStage.VERIFICATION_AUDIT,
                 },
              },
              include: {
                 element_scores: true,
                 assigned_auditor: {
                    select: {
                       user_id: true,
                       full_name: true,
                       email: true,
                       internal_user: {
                          include: {
                             faculty: true,
                             department: true,
                             lab_admins: {
                                include: {
                                   lab: {
                                      include: {
                                         faculty: true,
                                         department: true,
                                      },
                                   },
                                },
                             },
                          },
                       },
                    },
                 },
              },
           })
         : null;

      const dossierAuditorLabAdmin = verificationAudit?.assigned_auditor?.internal_user?.lab_admins?.find(
         (la) => la.lab?.faculty_id && la.lab.faculty_id !== lab.faculty_id
      ) || verificationAudit?.assigned_auditor?.internal_user?.lab_admins?.[0];

      const dossierAuditorFacultyName =
         dossierAuditorLabAdmin?.lab?.faculty?.faculty_name ||
         verificationAudit?.assigned_auditor?.internal_user?.faculty?.faculty_name ||
         '';
      const dossierAuditorDepartmentName =
         dossierAuditorLabAdmin?.lab?.department?.department_name ||
         verificationAudit?.assigned_auditor?.internal_user?.department?.department_name ||
         '';

      const allCycles = await this.prisma.labAuditCycle.findMany({
         where: { lab_id: labId },
         select: {
            cycle_year: true,
            completed_at: true,
            current_stage: true,
            committee_decision: {
               select: {
                  awarded_star: true,
                  decision: true,
                  valid_from: true,
                  valid_until: true,
               },
            },
         },
         orderBy: { cycle_year: 'desc' },
      });



      return {
         cycle: {
            audit_cycle_id: cycle?.audit_cycle_id || null,
            cycle_year: cycleYear,
            current_stage: cycle?.current_stage || ('NOT_STARTED' as any),
            current_attempt: cycle?.current_attempt || 1,
            is_sc_pass: Boolean(cycle?.is_sc_pass),
            sc_submitted_at: cycle?.sc_submitted_at || (cycle?.is_sc_pass ? cycle?.sc_passed_at : null),
            sc_passed_at: cycle?.sc_passed_at || null,
            is_sc_submitted: isScSubmitted,
            reaudit_reason: cycle?.reaudit_reason || null,
            reaudit_requested_at: cycle?.reaudit_requested_at || null,
            reaudit_stage: cycle?.reaudit_stage || null,
            reaudit_requested_by: cycle?.reaudit_requested_by || null,
            reaudit_requester_name: (cycle as any)?.reaudit_requester?.full_name || null,
            started_at: cycle?.started_at || null,
            completed_at: cycle?.completed_at || null,
            committee_decision: cycle
               ? await this.prisma.starCommitteeDecision.findUnique({
                    where: { audit_cycle_id: cycle.audit_cycle_id },
                    include: { recorder: { select: { user_id: true, full_name: true, email: true } } },
                 })
               : null,
         },
         available_cycles: allCycles,
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         stats: {
            total_items: masterItems.length,
            violation_count: violationCount,
            compliant_count: compliantCount,
            unanswered_count: unansweredCount,
            is_all_answered: unansweredCount === 0,
            is_sc_pass: Boolean(cycle?.is_sc_pass),
            is_sc_submitted: isScSubmitted,
            rtp_summary: rtpSummary,
         },
         items: itemsWithResponse,
         rtp_summary: rtpSummary,
         self_audit: selfAudit
            ? {
                 audit_id: selfAudit.audit_id,
                 stage: selfAudit.stage,
                 status: selfAudit.status,
                 submitted_at: selfAudit.submitted_at,
                 is_submitted: selfAudit.status === StarAuditStatus.SUBMITTED,
              }

            : null,
         verification_audit: verificationAudit
            ? {
                 audit_id: verificationAudit.audit_id,
                 stage: verificationAudit.stage,
                 status: verificationAudit.status,
                 submitted_at: verificationAudit.submitted_at,
                 assigned_auditor_id: verificationAudit.assigned_auditor_id,
                 assigned_auditor_at: verificationAudit.assigned_auditor_at,
                 assigned_auditor: verificationAudit.assigned_auditor
                    ? {
                         user_id: verificationAudit.assigned_auditor.user_id,
                         full_name: verificationAudit.assigned_auditor.full_name,
                         email: verificationAudit.assigned_auditor.email,
                         faculty_name: dossierAuditorFacultyName,
                         department_name: dossierAuditorDepartmentName,
                      }
                    : null,
              }
            : null,
      };
   }

   async recordCommitteeDecision(user: any, body: RecordCommitteeDecisionDto) {
      if (user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException('Only Super Admin can record a committee decision.');
      }

      const targetYear = body.cycle_year || new Date().getFullYear();
      const meetingDate = new Date(`${body.meeting_date}T00:00:00.000Z`);
      if (Number.isNaN(meetingDate.getTime())) {
         throw new BadRequestException('A valid committee meeting date is required.');
      }

      const validUntil = new Date(meetingDate);
      const meetingMonth = validUntil.getUTCMonth();
      validUntil.setUTCFullYear(validUntil.getUTCFullYear() + 2);
      if (validUntil.getUTCMonth() !== meetingMonth) {
         validUntil.setUTCMonth(meetingMonth + 1, 0);
      }

      return this.prisma.$transaction(async (tx) => {
         const cycle = await tx.labAuditCycle.findUnique({
            where: {
               lab_id_cycle_year: {
                  lab_id: body.lab_id,
                  cycle_year: targetYear,
               },
            },
            include: {
               audits: {
                  where: { stage: AuditStage.VERIFICATION_AUDIT },
                  include: { element_scores: true },
               },
               committee_decision: true,
            },
         });

         if (!cycle) {
            throw new NotFoundException('No audit cycle found for this laboratory and year.');
         }
         if (cycle.completed_at || cycle.committee_decision) {
            throw new BadRequestException('A committee decision has already been recorded for this audit cycle.');
         }
         if (cycle.current_stage !== AuditStage.COMMITTEE_DECISION) {
            throw new BadRequestException('Audit Verification must be completed before recording the committee decision.');
         }

         const verificationAudit = cycle.audits[0];
         if (!verificationAudit || verificationAudit.status !== StarAuditStatus.SUBMITTED) {
            throw new BadRequestException('Audit Verification must be submitted before recording the committee decision.');
         }

         const proposedStar = Number(
            verificationAudit.element_scores.reduce((sum, score) => sum + Number(score.contribution_rating), 0).toFixed(2)
         );
         if (!Number.isFinite(proposedStar) || proposedStar < 1 || proposedStar > 6) {
            throw new BadRequestException('The auditor proposed star rating is invalid.');
         }

         const awardedStar = body.decision === CommitteeDecisionOutcome.AWARD_AS_PROPOSED
            ? proposedStar
            : Number(body.awarded_star);
         if (
            !Number.isFinite(awardedStar) ||
            awardedStar < 1 ||
            awardedStar > 6 ||
            Math.round(awardedStar * 100) !== awardedStar * 100
         ) {
            throw new BadRequestException('A final awarded star rating from 1.00 to 6.00 with up to two decimal places is required.');
         }

         const decision = await tx.starCommitteeDecision.create({
            data: {
               audit_cycle_id: cycle.audit_cycle_id,
               decision: body.decision,
               proposed_star: proposedStar,
               awarded_star: awardedStar,
               meeting_date: meetingDate,
               meeting_minutes: body.meeting_minutes?.trim() || null,
               remarks: body.remarks?.trim() || null,
               valid_from: meetingDate,
               valid_until: validUntil,
               recorded_by: user.user_id,
            },
            include: {
               recorder: { select: { user_id: true, full_name: true, email: true } },
            },
         });

         await tx.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: { completed_at: new Date() },
         });

         return { success: true, decision };
      });
   }

   /**
    * Save Safety Compliance draft (allows partial answers and auto-generates RTPs on violations)
    */
   async saveDraft(user: any, dto: SaveSafetyComplianceDraftDto) {
      await this.validateUserLabAccess(user, dto.lab_id);
      await this.ensureScMasterItems();
      const cycle = await this.getOrCreateAuditCycle(dto.lab_id, dto.cycle_year);

      const isRfacOrAdmin =
         user.role === 'SUPER_ADMIN' ||
         user.role === 'PTJ_ADMIN' ||
         user.role === 'RFAC_CHAIR' ||
         user.role === 'RFAC_SECRETARIAT' ||
         user.role === 'RFAC_REVIEWER';

      for (const item of dto.responses) {
         const existing = await this.prisma.starSafetyComplianceResponse.findUnique({
            where: {
               audit_cycle_id_sc_item_id: {
                  audit_cycle_id: cycle.audit_cycle_id,
                  sc_item_id: item.sc_item_id,
               },
            },
            include: {
               submitter: {
                  select: { user_id: true, role: true },
               },
            },
         });

         const isExistingRfacFlag = Boolean(
            existing &&
            existing.is_violate === true &&
            existing.remark?.includes('Flagged as violation by RFaC')
         );

         // If item is unanswered (is_violate === null), remove the response record
         if (item.is_violate === null || item.is_violate === undefined) {
            if (existing) {
               // Prevent lab users / PIC from overriding or removing an RFaC auditor flag
               if (isExistingRfacFlag && !isRfacOrAdmin) {
                  continue;
               }
               // Delete associated RTP if exists and not yet VERIFIED by auditor/RFaC
               const existingRtp = await this.prisma.starRtp.findUnique({
                  where: { sc_response_id: existing.sc_response_id },
               });
               if (existingRtp && existingRtp.status !== StarRtpStatus.VERIFIED) {
                  if (existingRtp.fix_evidence_url) {
                     this.deleteFileOrUrls(existingRtp.fix_evidence_url);
                  }
                  await this.prisma.starRtp.delete({
                     where: { rtp_id: existingRtp.rtp_id },
                  });
               }
               if (existing.evidence_url) {
                  this.deleteFileOrUrls(existing.evidence_url);
               }
               await this.prisma.starSafetyComplianceResponse.delete({
                  where: { sc_response_id: existing.sc_response_id },
               });
            }
            continue;
         }

         let targetIsViolate = item.is_violate;
         let targetRemark = item.remark || null;
         let targetSubmittedBy = user.user_id;

         // If the item already exists and neither its violation status, remark, nor evidence changed,
         // preserve the original submitter so RFaC actions on other items don't overwrite this item's author!
         if (
            existing &&
            existing.is_violate === targetIsViolate &&
            (existing.remark || null) === targetRemark &&
            (existing.evidence_url || null) === (item.evidence_url || null)
         ) {
            targetSubmittedBy = existing.submitted_by || user.user_id;
         }

         // Prevent lab users / PIC from overriding or removing an RFaC auditor flag
         if (isExistingRfacFlag && !isRfacOrAdmin) {
            targetIsViolate = true;
            targetSubmittedBy = existing?.submitted_by || user.user_id;
            if (!targetRemark?.includes('Flagged as violation by RFaC')) {
               const clean = targetRemark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() || '';
               targetRemark = clean ? `${clean} [Flagged as violation by RFaC]` : '[Flagged as violation by RFaC]';
            }
         }

         // Clean up old evidence file if evidence_url is updated/removed
         if (existing && existing.evidence_url && item.evidence_url !== undefined && existing.evidence_url !== item.evidence_url) {
            this.deleteFileOrUrls(existing.evidence_url);
         }

         const response = await this.prisma.starSafetyComplianceResponse.upsert({
            where: {
               audit_cycle_id_sc_item_id: {
                  audit_cycle_id: cycle.audit_cycle_id,
                  sc_item_id: item.sc_item_id,
               },
            },
            update: {
               is_violate: targetIsViolate,
               evidence_url: item.evidence_url || null,
               remark: targetRemark,
               submitted_by: targetSubmittedBy,
            },
            create: {
               audit_cycle_id: cycle.audit_cycle_id,
               sc_item_id: item.sc_item_id,
               is_violate: targetIsViolate,
               evidence_url: item.evidence_url || null,
               remark: targetRemark,
               submitted_by: user.user_id,
               submitted_at: null,
            },
         });

         if (targetIsViolate) {
            // Auto-create OPEN RTP if not exists
            await this.prisma.starRtp.upsert({
               where: { sc_response_id: response.sc_response_id },
               update: {},
               create: {
                  audit_cycle_id: cycle.audit_cycle_id,
                  sc_response_id: response.sc_response_id,
                  status: StarRtpStatus.OPEN,
               },
            });
         } else {
            // If violation removed by authorized user, cleanly remove associated RTP if not yet VERIFIED by auditor/RFaC
            const existingRtp = await this.prisma.starRtp.findUnique({
               where: { sc_response_id: response.sc_response_id },
            });
            if (existingRtp && existingRtp.status !== StarRtpStatus.VERIFIED) {
               if (existingRtp.fix_evidence_url) {
                  this.deleteFileOrUrls(existingRtp.fix_evidence_url);
               }
               await this.prisma.starRtp.delete({
                  where: { rtp_id: existingRtp.rtp_id },
               });
            }
         }
      }

      // Recalculate cycle status after saving draft responses
      const totalViolationsCount = await this.prisma.starSafetyComplianceResponse.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            is_violate: true,
         },
      });

      const openScRtpsCount = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            sc_response_id: { not: null },
            status: StarRtpStatus.OPEN,
         },
      });

      const totalResponsesCount = await this.prisma.starSafetyComplianceResponse.count({
         where: { audit_cycle_id: cycle.audit_cycle_id },
      });
      const totalMasterCount = await this.prisma.starSafetyComplianceItem.count();

      // In draft mode, unsubmitted cycles (current_stage === SAFETY_COMPLIANCE and no sc_passed_at)
      // must NOT auto-pass without explicitly clicking the "Submit Safety Compliance" button.
      const unverifiedScRtpsCount = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            sc_response_id: { not: null },
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      const isAlreadySubmitted = Boolean(
         cycle.sc_submitted_at ||
         cycle.sc_passed_at ||
         cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE
      );

      if (unverifiedScRtpsCount > 0) {
         const selfAudit = await this.prisma.starAudit.findUnique({
            where: {
               audit_cycle_id_stage: {
                  audit_cycle_id: cycle.audit_cycle_id,
                  stage: AuditStage.SELF_AUDIT,
               },
            },
         });
         const isSelfAuditAlreadySubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const newStage = !isSelfAuditAlreadySubmitted && cycle.current_stage === AuditStage.SELF_AUDIT
            ? AuditStage.SAFETY_COMPLIANCE
            : cycle.current_stage;

         if (cycle.is_sc_pass || cycle.current_stage !== newStage) {
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: cycle.audit_cycle_id },
               data: {
                  is_sc_pass: false,
                  current_stage: newStage,
               },
            });
            cycle.is_sc_pass = false;
            cycle.current_stage = newStage;
         }
      } else if (unverifiedScRtpsCount === 0 && isAlreadySubmitted && totalResponsesCount >= totalMasterCount && !cycle.is_sc_pass) {
         await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: {
               is_sc_pass: true,
               sc_passed_at: cycle.sc_passed_at || new Date(),
               current_stage:
                  cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                     ? AuditStage.SELF_AUDIT
                     : cycle.current_stage,
            },
         });
      }

      return this.getSafetyComplianceOverview(user, dto.lab_id, dto.cycle_year);
   }

   /**
    * Submit Safety Compliance evaluation
    */
   async submitSafetyCompliance(user: any, dto: SubmitSafetyComplianceDto) {
      await this.validateUserLabAccess(user, dto.lab_id);
      await this.ensureScMasterItems();
      const cycle = await this.getOrCreateAuditCycle(dto.lab_id, dto.cycle_year);

      const totalMasterCount = await this.prisma.starSafetyComplianceItem.count();
      if (dto.responses.length < totalMasterCount) {
         throw new BadRequestException(
            `All ${totalMasterCount} items must be evaluated before submitting Safety Compliance.`
         );
      }

      // Save all responses
      await this.saveDraft(user, dto);

      // Mark all responses as submitted_at = new Date()
      await this.prisma.starSafetyComplianceResponse.updateMany({
         where: { audit_cycle_id: cycle.audit_cycle_id },
         data: {
            submitted_at: new Date(),
         },
      });

      const violations = dto.responses.filter((r) => r.is_violate === true);

      let updatedCycle = cycle;

      if (violations.length === 0) {
         // Zero tolerance passed immediately!
         updatedCycle = await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: {
               is_sc_pass: true,
               sc_submitted_at: new Date(),
               sc_passed_at: new Date(),
               current_stage:
                  cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                     ? AuditStage.SELF_AUDIT
                     : cycle.current_stage,
            },
         });
      } else {
         // Has violations -> lab can submit, but stage 2 remains locked until all RTPs are verified by RFaC
         const unverifiedScRtps = await this.prisma.starRtp.count({
            where: {
               audit_cycle_id: cycle.audit_cycle_id,
               sc_response_id: { not: null },
               status: { not: StarRtpStatus.VERIFIED },
            },
         });
         const isAllVerified = unverifiedScRtps === 0;

         updatedCycle = await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: {
               is_sc_pass: isAllVerified,
               sc_submitted_at: new Date(),
               sc_passed_at: isAllVerified ? new Date() : null,
               current_stage:
                  isAllVerified && cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                     ? AuditStage.SELF_AUDIT
                     : cycle.current_stage,
            },
         });
      }


      return {
         success: true,
         is_sc_pass: updatedCycle.is_sc_pass,
         violation_count: violations.length,
         overview: await this.getSafetyComplianceOverview(user, dto.lab_id, dto.cycle_year),
      };
   }

   /**
    * Get lab staff members for RTP assignment
    */
   async getLabStaff(user: any, labId: string) {
      await this.validateUserLabAccess(user, labId);

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: {
            lab_admins: {
               include: {
                  user: {
                     include: {
                        user: true,
                     },
                  },
               },
            },
         },
      });

      if (!lab) {
         throw new NotFoundException(`Lab ${labId} not found`);
      }

      const staffMap = new Map<string, { user_id: string; full_name: string; email: string; staff_id?: string; role?: string }>();

      for (const admin of lab.lab_admins) {
         if (admin.user?.user && admin.user.user.is_active !== false) {
            staffMap.set(admin.user.user.user_id, {
               user_id: admin.user.user.user_id,
               full_name: admin.user.user.full_name,
               email: admin.user.user.email,
               staff_id: admin.user.matric_or_staff_id,
               role: 'LAB_ADMIN',
            });
         }
      }

      return Array.from(staffMap.values());
   }

   /**
    * Get cycle RTPs with filters
    */
   async getCycleRtps(user: any, labId: string, year?: number, source?: string, status?: string) {
      await this.validateUserLabAccess(user, labId);

      const cycleYear = year || new Date().getFullYear();
      const cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: cycleYear,
            },
         },
         include: {
            reaudit_requester: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
               },
            },
         },
      });

      if (!cycle) {
         return [];
      }

      const whereClause: any = {
         audit_cycle_id: cycle.audit_cycle_id,
      };

      if (status && status !== 'ALL') {
         whereClause.status = status as StarRtpStatus;
      }

      if (source === 'SAFETY_COMPLIANCE') {
         whereClause.sc_response_id = { not: null };
      } else if (source === 'SELF_AUDIT') {
         whereClause.audit_response_id = { not: null };
      }

      const rtps = await this.prisma.starRtp.findMany({
         where: whereClause,
         include: {
            sc_response: {
               include: {
                  sc_item: true,
                  submitter: {
                     select: { user_id: true, full_name: true, email: true },
                  },
               },
            },
            audit_response: {
               include: {
                  checklist_item: true,
                  answerer: {
                     select: { user_id: true, full_name: true, email: true },
                  },
               },
            },
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
            revision_requester: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
         orderBy: { created_at: 'desc' },
      });

      const allCycleRtps = await this.prisma.starRtp.findMany({
         where: { audit_cycle_id: cycle.audit_cycle_id },
      });

      return {
         cycle: {
            audit_cycle_id: cycle.audit_cycle_id,
            cycle_year: cycle.cycle_year,
            current_stage: cycle.current_stage,
            is_sc_pass: cycle.is_sc_pass,
         },
         summary: {
            total: allCycleRtps.length,
            open: allCycleRtps.filter((r) => r.status === StarRtpStatus.OPEN).length,
            completed: allCycleRtps.filter((r) => r.status === StarRtpStatus.COMPLETED).length,
            verified: allCycleRtps.filter((r) => r.status === StarRtpStatus.VERIFIED).length,
         },
         rtps: rtps.map((r) => this.formatRtp(r)),
      };
   }

   /**
    * Update RTP corrective action plan
    */
   async updateRtpPlan(rtpId: string, user: any, dto: SaveRtpPlanDto) {
      const rtp = await this.prisma.starRtp.findUnique({
         where: { rtp_id: rtpId },
         include: {
            audit_cycle: true,
         },
      });

      if (!rtp) {
         throw new NotFoundException(`RTP ${rtpId} not found`);
      }

      await this.validateUserLabAccess(user, rtp.audit_cycle.lab_id);

      const updated = await this.prisma.starRtp.update({
         where: { rtp_id: rtpId },
         data: {
            issue_description: dto.issue_description !== undefined ? (dto.issue_description?.trim() || null) : rtp.issue_description,
            corrective_action: dto.corrective_action !== undefined ? (dto.corrective_action?.trim() || null) : rtp.corrective_action,
            responsible_user_id: dto.responsible_user_id !== undefined ? (dto.responsible_user_id || null) : rtp.responsible_user_id,
            target_date: dto.target_date ? new Date(dto.target_date) : rtp.target_date,
         },
         include: {
            sc_response: {
               include: { sc_item: true },
            },
            audit_response: {
               include: { checklist_item: true },
            },
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
            revision_requester: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
      });

      return {
         success: true,
         rtp: this.formatRtp(updated),
      };
   }

   /**
    * Complete RTP (mark as fix executed & proof uploaded)
    */
   async completeRtp(rtpId: string, user: any, dto: CompleteRtpDto) {
      const rtp = await this.prisma.starRtp.findUnique({
         where: { rtp_id: rtpId },
         include: {
            audit_cycle: true,
         },
      });

      if (!rtp) {
         throw new NotFoundException(`RTP ${rtpId} not found`);
      }

      await this.validateUserLabAccess(user, rtp.audit_cycle.lab_id);

      if (
         !rtp.issue_description ||
         !rtp.corrective_action ||
         !rtp.responsible_user_id ||
         !rtp.target_date
      ) {
         throw new BadRequestException(
            'Please complete and save Section 1 (Corrective Action Plan) before submitting fix execution.'
         );
      }

      if (!dto.fix_evidence_url) {
         throw new BadRequestException(
            'Proof of fix document is required before submitting corrective action.'
         );
      }

      if (
         dto.fix_evidence_url !== undefined &&
         rtp.fix_evidence_url &&
         rtp.fix_evidence_url !== dto.fix_evidence_url
      ) {
         this.deleteFileOrUrls(rtp.fix_evidence_url);
      }

      const updated = await this.prisma.starRtp.update({
         where: { rtp_id: rtpId },
         data: {
            completion_date: new Date(dto.completion_date),
            fix_evidence_url: dto.fix_evidence_url !== undefined ? dto.fix_evidence_url : null,
            completion_remark: dto.completion_remark !== undefined ? dto.completion_remark : null,
            status: StarRtpStatus.COMPLETED,
         },
         include: {
            sc_response: {
               include: { sc_item: true },
            },
            audit_response: {
               include: { checklist_item: true },
            },
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
            revision_requester: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
      });

      // Lab submitted fix -> awaiting RFaC reviewer verification

      return {
         success: true,
         rtp: this.formatRtp(updated),
      };
   }

   /**
    * Verify RTP (RFaC reviewer/PTj admin confirms the fix)
    */
   async verifyRtp(rtpId: string, user: any, dto: VerifyRtpDto) {
      const rtp = await this.prisma.starRtp.findUnique({
         where: { rtp_id: rtpId },
         include: {
            audit_cycle: true,
         },
      });

      if (!rtp) {
         throw new NotFoundException(`RTP ${rtpId} not found`);
      }

      // Verification strictly requires Super Admin / RFaC Auditor authorization
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'PTJ_ADMIN') {
         throw new ForbiddenException({
            code: 'rfac_auditor_required',
            message: 'Only Super Admin / RFaC Auditor can verify and endorse Corrective Action Plans.',
         });
      }

      const updated = await this.prisma.starRtp.update({
         where: { rtp_id: rtpId },
         data: {
            status: StarRtpStatus.VERIFIED,
            verified_by: user.user_id,
            verified_at: new Date(),
            verification_remark: dto.verification_remark ?? rtp.verification_remark,
         },
         include: {
            sc_response: {
               include: { sc_item: true },
            },
            audit_response: {
               include: { checklist_item: true },
            },
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
            revision_requester: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
      });

      // Check if ALL SC RTPs for this cycle are now VERIFIED
      const remainingUnverifiedSc = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: rtp.audit_cycle_id,
            sc_response_id: { not: null },
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      if (remainingUnverifiedSc === 0) {
         const cycle = await this.prisma.labAuditCycle.findUnique({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const scResponseCount = await this.prisma.starSafetyComplianceResponse.count({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const totalMaster = await this.prisma.starSafetyComplianceItem.count();

         const isAlreadySubmitted = Boolean(
            cycle && (cycle.sc_submitted_at || cycle.sc_passed_at || cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
         );

         if (isAlreadySubmitted && scResponseCount >= totalMaster && cycle) {
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: rtp.audit_cycle_id },
               data: {
                  is_sc_pass: true,
                  sc_passed_at: cycle.sc_passed_at || new Date(),
                  current_stage:
                     cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                        ? AuditStage.SELF_AUDIT
                        : cycle.current_stage,
               },
            });
         }
      }

      // Check if ALL RTPs for this cycle are now VERIFIED
      const remainingUnverified = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: rtp.audit_cycle_id,
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      if (remainingUnverified === 0) {
         const cycle = await this.prisma.labAuditCycle.findUnique({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const scResponseCount = await this.prisma.starSafetyComplianceResponse.count({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const totalMaster = await this.prisma.starSafetyComplianceItem.count();

         const isAlreadySubmitted = Boolean(
            cycle && (cycle.sc_submitted_at || cycle.sc_passed_at || cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
         );

         if (isAlreadySubmitted && scResponseCount >= totalMaster && cycle) {
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: rtp.audit_cycle_id },
               data: {
                  is_sc_pass: true,
                  sc_passed_at: new Date(),
               },
            });
         }

         // Advance to Stage 03 (Verification Audit) if Self-Audit is submitted and auditor is assigned
         const selfAudit = await this.prisma.starAudit.findUnique({
            where: {
               audit_cycle_id_stage: {
                  audit_cycle_id: rtp.audit_cycle_id,
                  stage: AuditStage.SELF_AUDIT,
               },
            },
         });

         const verificationAudit = await this.prisma.starAudit.findUnique({
            where: {
               audit_cycle_id_stage: {
                  audit_cycle_id: rtp.audit_cycle_id,
                  stage: AuditStage.VERIFICATION_AUDIT,
               },
            },
         });

         if (
            selfAudit?.status === StarAuditStatus.SUBMITTED &&
            verificationAudit?.assigned_auditor_id &&
            cycle?.current_stage === AuditStage.SELF_AUDIT
         ) {
            await this.prisma.starAudit.updateMany({
               where: {
                  audit_cycle_id: rtp.audit_cycle_id,
                  stage: AuditStage.VERIFICATION_AUDIT,
               },
               data: {
                  status: StarAuditStatus.IN_PROGRESS,
                  submitted_at: null,
               },
            });

            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: rtp.audit_cycle_id },
               data: {
                  current_stage: AuditStage.VERIFICATION_AUDIT,
               },
            });
         }
      }

      return {
         success: true,
         rtp: this.formatRtp(updated),
      };
   }

   /**
    * Request revision on RTP (RFaC reviewer/PTj admin rejects fix and requests revision from lab)
    */
   async requestRtpRevision(rtpId: string, user: any, dto: RequestRtpRevisionDto) {
      const rtp = await this.prisma.starRtp.findUnique({
         where: { rtp_id: rtpId },
         include: {
            audit_cycle: true,
         },
      });

      if (!rtp) {
         throw new NotFoundException(`RTP ${rtpId} not found`);
      }

      if (user.role !== 'SUPER_ADMIN' && user.role !== 'PTJ_ADMIN') {
         throw new ForbiddenException({
            code: 'rfac_auditor_required',
            message: 'Only Super Admin / RFaC Auditor can request revision on Corrective Action Plans.',
         });
      }

      const updated = await this.prisma.starRtp.update({
         where: { rtp_id: rtpId },
         data: {
            status: StarRtpStatus.OPEN,
            revision_remark: dto.revision_remark,
            revision_requested_by: user.user_id,
            revision_requested_at: new Date(),
         },
         include: {
            sc_response: {
               include: { sc_item: true },
            },
            audit_response: {
               include: { checklist_item: true },
            },
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
            revision_requester: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
      });

      return {
         success: true,
         rtp: this.formatRtp(updated),
      };
   }

   /**
    * Get audit cycle history and previous star ratings for a laboratory
    */
   async getLabCycleHistory(user: any, labId: string) {
      await this.validateUserLabAccess(user, labId);

      const currentYear = new Date().getFullYear();

      const cycles = await this.prisma.labAuditCycle.findMany({
         where: { lab_id: labId },
         orderBy: { cycle_year: 'desc' },
         include: {
            rtps: true,
            committee_decision: true,
         },
      });

      // Filter for past cycles (prior to current cycle)
      const pastCycles = cycles
         .filter((c) => c.cycle_year < currentYear)
         .map((c) => {
            // Compute realistic tier info based on cycle stage/data
            const isCompleted = Boolean(c.completed_at && c.committee_decision);
            const rating = c.committee_decision && isCompleted
               ? Number(c.committee_decision.awarded_star)
               : c.is_sc_pass
                  ? 5
                  : 4;
            const tierName =
               rating === 6
                  ? '6 Stars (90-100%)'
                  : rating === 5
                     ? '5 Stars (80-89%)'
                     : rating === 4
                        ? '4 Stars (70-79%)'
                        : rating === 3
                           ? '3 Stars (60-69%)'
                           : '1-2 Stars (< 60%)';

            return {
               cycle_id: c.audit_cycle_id,
               cycle_year: c.cycle_year,
               stage: c.current_stage,
               is_sc_pass: c.is_sc_pass,
               completed_at: c.completed_at,
               star_rating: rating,
               star_tier: tierName,
               overall_score: Number(((rating / 6) * 100).toFixed(2)),
               total_rtps: c.rtps.length,
               verified_rtps: c.rtps.filter((r) => r.status === StarRtpStatus.VERIFIED).length,
               lead_auditor: 'UM Safety & Health Accreditation Panel',
            };
         });

      return {
         lab_id: labId,
         current_year: currentYear,
         past_cycles: pastCycles,
         latest_past_achievement: pastCycles.length > 0 ? pastCycles[0] : null,
      };
   }

   /**
    * Calculate Rating Tier (1 to 6) based on Percentage YES:
    * 90% to 100% = 6
    * 80% to 89.99% = 5
    * 70% to 79.99% = 4
    * 60% to 69.99% = 3
    * 30% to 59.99% = 2
    * 0% to 29.99% = 1
    */
   calculateRatingTier(percentageYes: number): number {
      if (percentageYes >= 90) return 6;
      if (percentageYes >= 80) return 5;
      if (percentageYes >= 70) return 4;
      if (percentageYes >= 60) return 3;
      if (percentageYes >= 30) return 2;
      return 1;
   }

   /**
    * Recalculate and update StarElementScore records for a given StarAudit.
    */
   async recalculateSelfAuditScores(auditId: string) {
      const elements = await this.prisma.starChecklistElement.findMany({
         include: {
            checklist_items: true,
         },
         orderBy: { element_code: 'asc' },
      });

      const responses = await this.prisma.starAuditResponse.findMany({
         where: { audit_id: auditId },
         include: {
            checklist_item: true,
         },
      });

      for (const element of elements) {
         const elementItems = element.checklist_items;
         const totalOriginal = elementItems.length || element.total_original_list;

         const elementResponses = responses.filter(
            (r) => r.checklist_item?.element_id === element.element_id
         );

         const numOfNa = elementResponses.filter((r) => r.audit_response === 'N/A').length;
         const totalAfterDeductNa = Math.max(0, totalOriginal - numOfNa);
         const numYesOnly = elementResponses.filter((r) => r.audit_response === 'YES').length;

         const percentageYes =
            totalAfterDeductNa > 0
               ? Number(((numYesOnly / totalAfterDeductNa) * 100).toFixed(2))
               : 0;

         const rating = this.calculateRatingTier(percentageYes);
         const contributionRating = Number((rating * Number(element.weightage)).toFixed(4));

         await this.prisma.starElementScore.upsert({
            where: {
               audit_id_element_id: {
                  audit_id: auditId,
                  element_id: element.element_id,
               },
            },
            update: {
               num_of_na: numOfNa,
               total_list_after_deduct_na: totalAfterDeductNa,
               num_yes_only: numYesOnly,
               percentage_yes: percentageYes,
               rating: rating,
               contribution_rating: contributionRating,
            },
            create: {
               audit_id: auditId,
               element_id: element.element_id,
               num_of_na: numOfNa,
               total_list_after_deduct_na: totalAfterDeductNa,
               num_yes_only: numYesOnly,
               percentage_yes: percentageYes,
               rating: rating,
               contribution_rating: contributionRating,
            },
         });
      }

      const updatedScores = await this.prisma.starElementScore.findMany({
         where: { audit_id: auditId },
         include: { element: true },
         orderBy: { element: { element_code: 'asc' } },
      });

      const totalContribution = updatedScores.reduce(
         (acc, s) => acc + Number(s.contribution_rating),
         0
      );

      const finalStarRating = Number(totalContribution.toFixed(2));

      return {
         scores: updatedScores,
         total_contribution: finalStarRating,
         star_rating: finalStarRating,
         star_tier: `${finalStarRating.toFixed(2)} ★`,
      };
   }

   /**
    * Get full Stage 02 Self-Audit overview for a laboratory
    */
   async getSelfAuditOverview(user: any, labId: string, cycleYear?: number) {
      await this.validateUserLabAccess(user, labId);

      const targetYear = cycleYear || new Date().getFullYear();

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: {
            faculty: true,
            department: true,
         },
      });

      if (!lab) {
         throw new NotFoundException('Laboratory not found');
      }

      // Check active audit cycle
      let cycle: any = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: targetYear,
            },
         },
         include: {
            reaudit_requester: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
               },
            },
         },
      });

      if (!cycle) {
         const allCycles = await this.prisma.labAuditCycle.findMany({
            where: { lab_id: labId },
            include: {
               committee_decision: true,
            },
            orderBy: { cycle_year: 'desc' },
         });

         const elements = await this.prisma.starChecklistElement.findMany({
            include: {
               checklist_items: {
                  orderBy: { item_number: 'asc' },
               },
            },
            orderBy: { element_code: 'asc' },
         });

         const isUserAppointedAuditorForLab = Boolean(
            await this.prisma.starAudit.findFirst({
               where: {
                  assigned_auditor_id: user.user_id,
                  audit_cycle: {
                     lab_id: labId,
                  },
               },
            }) ||
            user.role === 'SUPER_ADMIN' ||
            user.role === 'PTJ_ADMIN'
         );

         return {
            lab: {
               lab_id: lab.lab_id,
               lab_name: lab.lab_name,
               location: lab.location,
               faculty_name: lab.faculty?.faculty_name || '',
               department_name: lab.department?.department_name || '',
            },
            available_cycles: allCycles,
            cycle: {
               audit_cycle_id: null,
               cycle_year: targetYear,
               current_stage: 'NOT_STARTED' as any,
               current_attempt: 1,
               is_sc_pass: false,
               sc_passed_at: null,
               reaudit_reason: null,
               reaudit_requested_at: null,
               reaudit_stage: null,
               reaudit_requested_by: null,
               reaudit_requester_name: null,
               started_at: null,
               completed_at: null,
            },
            self_audit: {
               audit_id: null,
               stage: AuditStage.SELF_AUDIT,
               status: 'NOT_STARTED' as any,
               submitted_at: null,
               responses: {},
               scores: [],
               star_rating: 0,
            },
            verification_audit: {
               audit_id: null,
               stage: AuditStage.VERIFICATION_AUDIT,
               status: 'NOT_STARTED' as any,
               submitted_at: null,
               assigned_auditor_id: null,
               assigned_auditor_at: null,
               assigned_auditor: null,
               responses: {},
               scores: [],
               star_rating: 0,
            },
            elements: elements.map((el) => ({
               element_id: el.element_id,
               element_code: el.element_code,
               element_name: el.element_name,
               weightage: Number(el.weightage),
               total_items: el.checklist_items.length,
               items: el.checklist_items.map((item) => ({
                  checklist_item_id: item.checklist_item_id,
                  element_id: item.element_id,
                  item_number: item.item_number,
                  sub_element_title: item.sub_element_title,
                  checklist_item: item.checklist_item,
                  expected_evidence: item.expected_evidence,
                  evidence_group_id: item.evidence_group_id,
                  self_response: null,
                  verification_response: null,
                  rtp: null,
               })),
            })),
            summary: {
               total_items: 0,
               answered_count: 0,
               unanswered_count: 0,
               is_all_answered: false,
               discrepancy_count: 0,
               rtp_count: 0,
               star_rating: 0,
            },
            has_unverified_rtps: false,
            is_appointed_auditor: isUserAppointedAuditorForLab,
         };
      }

      const isScPassed = Boolean(
         cycle?.is_sc_pass ||
         (cycle?.current_attempt && cycle.current_attempt > 1) ||
         (cycle && cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
      );
      const isSuperOrPtjAdmin = user.role === 'SUPER_ADMIN' || user.role === 'PTJ_ADMIN';
      const isAppointedAuditor = await this.prisma.starAudit.findFirst({
         where: {
            assigned_auditor_id: user.user_id,
            audit_cycle: {
               lab_id: labId,
            },
         },
      });

      if (!isScPassed && !isSuperOrPtjAdmin && !isAppointedAuditor) {
         throw new ForbiddenException(
            'Stage 01: Safety Compliance must be completed and passed before accessing Stage 02: 10-Element Self-Audit evaluation.'
         );
      }

      // Ensure StarAudit with stage SELF_AUDIT exists
      let audit: any = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
            },
         },
         include: {
            responses: {
               include: {
                  checklist_item: true,
                  rtp: {
                     include: {
                        responsible_user: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                        verifier: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                        revision_requester: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                     },
                  },
               },
            },
            element_scores: {
               include: {
                  element: true,
               },
               orderBy: {
                  element: { element_code: 'asc' },
               },
            },
         },
      });

      if (!audit) {
         audit = {
            audit_id: '',
            audit_cycle_id: cycle.audit_cycle_id,
            stage: AuditStage.SELF_AUDIT,
            status: StarAuditStatus.IN_PROGRESS,
            submitted_at: null,
            assigned_auditor_id: null,
            responses: [],
            element_scores: [],
         };
      }

      // Load all 10 elements with 158 checklist items
      const elements = await this.prisma.starChecklistElement.findMany({
         include: {
            checklist_items: {
               orderBy: { item_number: 'asc' },
            },
         },
         orderBy: { element_code: 'asc' },
      });

      // Natural sort checklist items within each element (A1, A2 ... A15)
      elements.forEach((el) => {
         el.checklist_items.sort((a, b) => {
            const numA = parseInt(a.item_number.replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(b.item_number.replace(/\D/g, ''), 10) || 0;
            return numA - numB;
         });
      });

      // Recalculate scores to ensure fresh calculation
      const scoreCalculation: any = audit.audit_id
         ? await this.recalculateSelfAuditScores(audit.audit_id)
         : { scores: [], total_contribution: 0, star_rating: 0, star_tier: '0.00 ★' };

      // Build responses map for fast lookup
      const responsesMap: Record<string, any> = {};
      audit.responses.forEach((resp) => {
         responsesMap[resp.checklist_item_id] = {
            audit_response_id: resp.audit_response_id,
            checklist_item_id: resp.checklist_item_id,
            audit_response: resp.audit_response,
            audit_evidence_url: resp.audit_evidence_url,
            remark: resp.remark,
            answered_by: resp.answered_by,
            answered_at: resp.answered_at,
            rtp: resp.rtp ? this.formatRtp(resp.rtp, resp.checklist_item, resp) : null,
         };
      });

      // Compute statistics
      const allItems = elements.flatMap((el) => el.checklist_items);
      const totalItems = allItems.length;
      let answeredCount = 0;
      let yesCount = 0;
      let noCount = 0;
      let naCount = 0;

      allItems.forEach((item) => {
         const resp = responsesMap[item.checklist_item_id];
         if (resp && resp.audit_response) {
            answeredCount++;
            if (resp.audit_response === 'YES') yesCount++;
            else if (resp.audit_response === 'NO') noCount++;
            else if (resp.audit_response === 'N/A') naCount++;
         }
      });

      const elementProgress: Record<string, { total: number; answered: number; is_complete: boolean }> = {};
      elements.forEach((el) => {
         const elItems = el.checklist_items;
         const elTotal = elItems.length;
         const elAnswered = elItems.filter(
            (item) => responsesMap[item.checklist_item_id]?.audit_response != null
         ).length;
         elementProgress[el.element_code] = {
            total: elTotal,
            answered: elAnswered,
            is_complete: elTotal > 0 && elAnswered === elTotal,
         };
      });

      // Fetch verification audit if present
      const verificationAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
         },
         include: {
            assigned_auditor: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
                  internal_user: {
                     include: {
                        faculty: true,
                        department: true,
                        lab_admins: {
                           include: {
                              lab: {
                                 include: {
                                    faculty: true,
                                    department: true,
                                 },
                              },
                           },
                        },
                     },
                  },
               },
            },
         },
      });

      const overviewAuditorLabAdmin = verificationAudit?.assigned_auditor?.internal_user?.lab_admins?.find(
         (la) => la.lab?.faculty_id && la.lab.faculty_id !== lab.faculty_id
      ) || verificationAudit?.assigned_auditor?.internal_user?.lab_admins?.[0];

      const overviewAuditorFacultyName =
         overviewAuditorLabAdmin?.lab?.faculty?.faculty_name ||
         verificationAudit?.assigned_auditor?.internal_user?.faculty?.faculty_name ||
         '';
      const overviewAuditorDepartmentName =
         overviewAuditorLabAdmin?.lab?.department?.department_name ||
         verificationAudit?.assigned_auditor?.internal_user?.department?.department_name ||
         '';

      const isVerificationAdmin = user.role === 'SUPER_ADMIN' || user.role === 'PTJ_ADMIN';
      const allCyclesWhereClause: any = { lab_id: labId };
      if (!isVerificationAdmin) {
         allCyclesWhereClause.audits = {
            some: {
               stage: AuditStage.VERIFICATION_AUDIT,
               assigned_auditor_id: user.user_id,
            },
         };
      }
      const allCycles = await this.prisma.labAuditCycle.findMany({
         where: allCyclesWhereClause,
         include: {
            committee_decision: true,
         },
         orderBy: { cycle_year: 'desc' },
      });

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         available_cycles: allCycles,
         cycle: {
            audit_cycle_id: cycle.audit_cycle_id,
            cycle_year: cycle.cycle_year,
            current_stage: cycle.current_stage,
            current_attempt: cycle.current_attempt || 1,
            is_sc_pass: cycle.is_sc_pass,
            sc_passed_at: cycle.sc_passed_at,
            reaudit_reason: cycle.reaudit_reason || null,
            reaudit_requested_at: cycle.reaudit_requested_at || null,
            reaudit_stage: cycle.reaudit_stage || null,
            reaudit_requested_by: cycle.reaudit_requested_by || null,
            reaudit_requester_name: (cycle as any).reaudit_requester?.full_name || null,
            started_at: cycle.started_at || null,
            completed_at: cycle.completed_at || null,
         },
         audit: {
            audit_id: audit.audit_id,
            stage: audit.stage,
            status: audit.status,
            submitted_at: audit.submitted_at,
            assigned_auditor_id: audit.assigned_auditor_id,
         },
         verification_audit: verificationAudit
            ? {
                 audit_id: verificationAudit.audit_id,
                 stage: verificationAudit.stage,
                 status: verificationAudit.status,
                 submitted_at: verificationAudit.submitted_at,
                 assigned_auditor_id: verificationAudit.assigned_auditor_id,
                 assigned_auditor_at: verificationAudit.assigned_auditor_at,
                 assigned_auditor: verificationAudit.assigned_auditor
                    ? {
                         user_id: verificationAudit.assigned_auditor.user_id,
                         full_name: verificationAudit.assigned_auditor.full_name,
                         email: verificationAudit.assigned_auditor.email,
                         faculty_name: overviewAuditorFacultyName,
                         department_name: overviewAuditorDepartmentName,
                      }
                    : null,
              }
            : null,
         elements: elements.map((el) => ({
            element_id: el.element_id,
            element_code: el.element_code,
            element_name: el.element_name,
            weightage: Number(el.weightage),
            total_original_list: el.total_original_list,
            checklist_items: el.checklist_items.map((item) => ({
               checklist_item_id: item.checklist_item_id,
               element_id: item.element_id,
               item_number: item.item_number,
               sub_element_title: item.sub_element_title,
               checklist_item: item.checklist_item,
               expected_evidence: item.expected_evidence,
               evidence_group_id: item.evidence_group_id,
            })),
         })),
         responses: responsesMap,
         element_scores: scoreCalculation.scores.map((s) => ({
            element_score_id: s.element_score_id,
            element_id: s.element_id,
            element_code: s.element.element_code,
            element_name: s.element.element_name,
            weightage: Number(s.element.weightage),
            total_original_list: s.element.total_original_list || s.total_list_after_deduct_na + s.num_of_na,
            num_of_na: s.num_of_na,
            total_list_after_deduct_na: s.total_list_after_deduct_na,
            num_yes_only: s.num_yes_only,
            percentage_yes: Number(s.percentage_yes),
            rating: s.rating,
            contribution_rating: Number(s.contribution_rating),
         })),
         summary: {
            total_items: totalItems,
            answered_count: answeredCount,
            unanswered_count: totalItems - answeredCount,
            yes_count: yesCount,
            no_count: noCount,
            na_count: naCount,
            progress_percent: totalItems > 0 ? Math.round((answeredCount / totalItems) * 100) : 0,
            is_all_answered: totalItems > 0 && answeredCount === totalItems,
            is_submitted: audit.status === StarAuditStatus.SUBMITTED,
            total_contribution: scoreCalculation.total_contribution,
            star_rating: scoreCalculation.star_rating,
            star_tier: scoreCalculation.star_tier,
            element_progress: elementProgress,
         },
      };
   }

   /**
    * Save Stage 02 Self-Audit responses as draft
    */
   async saveSelfAuditDraft(user: any, body: SaveSelfAuditDraftDto) {
      await this.validateUserLabAccess(user, body.lab_id);

      const targetYear = body.cycle_year || new Date().getFullYear();

      const cycle = await this.getOrCreateAuditCycle(body.lab_id, targetYear);

      const isScPassed = Boolean(
         cycle.is_sc_pass ||
         (cycle.current_attempt && cycle.current_attempt > 1) ||
         cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE
      );
      if (!isScPassed) {
         throw new ForbiddenException(
            'Stage 01: Safety Compliance must be completed and passed before saving Self-Audit evaluation.'
         );
      }

      let audit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
            },
         },
      });

      if (!audit) {
         audit = await this.prisma.starAudit.create({
            data: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
               status: StarAuditStatus.IN_PROGRESS,
            },
         });
      }

      // Upsert responses
      for (const resp of body.responses) {
         if (!resp.checklist_item_id) continue;

         const respRecord = await this.prisma.starAuditResponse.upsert({
            where: {
               audit_id_checklist_item_id: {
                  audit_id: audit.audit_id,
                  checklist_item_id: resp.checklist_item_id,
               },
            },
            update: {
               audit_response: resp.audit_response !== undefined ? resp.audit_response : undefined,
               audit_evidence_url: resp.audit_evidence_url !== undefined ? resp.audit_evidence_url : undefined,
               remark: resp.remark !== undefined ? resp.remark : undefined,
               answered_by: user.user_id,
               answered_at: new Date(),
            },
            create: {
               audit_id: audit.audit_id,
               checklist_item_id: resp.checklist_item_id,
               audit_response: resp.audit_response || null,
               audit_evidence_url: resp.audit_evidence_url || null,
               remark: resp.remark || null,
               answered_by: user.user_id,
               answered_at: new Date(),
            },
            include: {
               checklist_item: true,
            },
         });

         if (resp.audit_response === 'NO') {
            // Auto-create OPEN RTP if not exists
            await this.prisma.starRtp.upsert({
               where: { audit_response_id: respRecord.audit_response_id },
               update: {},
               create: {
                  audit_cycle_id: cycle.audit_cycle_id,
                  audit_response_id: respRecord.audit_response_id,
                  status: StarRtpStatus.OPEN,
                  issue_description: null,
               },
            });
         } else if (resp.audit_response !== undefined) {
            // If answer is changed from NO to YES / N/A / null, delete the associated RTP if not yet VERIFIED by auditor/RFaC
            const existingRtp = await this.prisma.starRtp.findUnique({
               where: { audit_response_id: respRecord.audit_response_id },
            });
            if (existingRtp && existingRtp.status !== StarRtpStatus.VERIFIED) {
               if (existingRtp.fix_evidence_url) {
                  this.deleteFileOrUrls(existingRtp.fix_evidence_url);
               }
               await this.prisma.starRtp.delete({
                  where: { rtp_id: existingRtp.rtp_id },
               });
            }
         }
      }

      return this.getSelfAuditOverview(user, body.lab_id, targetYear);
   }

   /**
    * Submit Stage 02 Self-Audit
    */
   async submitSelfAudit(user: any, body: SubmitSelfAuditDto) {
      await this.validateUserLabAccess(user, body.lab_id);

      // Save all latest answers first
      await this.saveSelfAuditDraft(user, body);

      const targetYear = body.cycle_year || new Date().getFullYear();
      const overview = await this.getSelfAuditOverview(user, body.lab_id, targetYear);

      if (!overview.summary.is_all_answered) {
         throw new BadRequestException(
            `All 158 checklist items must be answered before submitting. Currently ${overview.summary.unanswered_count} items remain unanswered.`
         );
      }

      // Submission Guardrail: Submitting Self-Audit requires Stage 01 (Safety Compliance) to have 0 open violations
      if (overview.cycle?.audit_cycle_id) {
         const openScRtps = await this.prisma.starRtp.count({
            where: {
               audit_cycle_id: overview.cycle.audit_cycle_id,
               sc_response_id: { not: null },
               status: StarRtpStatus.OPEN,
            },
         });
         const openScViolationsWithoutRtp = await this.prisma.starSafetyComplianceResponse.count({
            where: {
               audit_cycle_id: overview.cycle.audit_cycle_id,
               is_violate: true,
               rtp: null,
            },
         });
         if (openScRtps > 0 || openScViolationsWithoutRtp > 0) {
            throw new BadRequestException(
               'Cannot submit Self-Audit: Stage 01 (Safety Compliance) has unresolved open violations. Please ensure all Safety Compliance items are compliant or have completed Corrective Action Plans (RTP).'
            );
         }
      }

      if (!overview.audit?.audit_id) {
         throw new BadRequestException('Cannot submit Self-Audit: cycle has not been initiated.');
      }
      const auditId = overview.audit.audit_id;

      // Update StarAudit status to SUBMITTED
      await this.prisma.starAudit.update({
         where: { audit_id: auditId },
         data: {
            status: StarAuditStatus.SUBMITTED,
            submitted_at: new Date(),
         },
      });

      if (overview.cycle?.audit_cycle_id) {
         // Check if there are any unverified RTPs in the cycle
         const unverifiedRtpsCount = await this.prisma.starRtp.count({
            where: {
               audit_cycle_id: overview.cycle.audit_cycle_id,
               status: { not: StarRtpStatus.VERIFIED },
            },
         });

         const verificationAudit = await this.prisma.starAudit.findUnique({
            where: {
               audit_cycle_id_stage: {
                  audit_cycle_id: overview.cycle.audit_cycle_id,
                  stage: AuditStage.VERIFICATION_AUDIT,
               },
            },
         });

         // Only advance to Stage 03: Verification Audit if ALL RTPs are verified AND an auditor is assigned
         const canAdvanceToVerification = unverifiedRtpsCount === 0 && Boolean(verificationAudit?.assigned_auditor_id);

         if (canAdvanceToVerification) {
            // Reset Stage 03 Verification Audit to IN_PROGRESS for the new attempt
            await this.prisma.starAudit.updateMany({
               where: {
                  audit_cycle_id: overview.cycle.audit_cycle_id,
                  stage: AuditStage.VERIFICATION_AUDIT,
               },
               data: {
                  status: StarAuditStatus.IN_PROGRESS,
                  submitted_at: null,
               },
            });
         }

         await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: overview.cycle.audit_cycle_id },
            data: {
               current_stage: canAdvanceToVerification ? AuditStage.VERIFICATION_AUDIT : AuditStage.SELF_AUDIT,
            },
         });
      }

      return {
         success: true,
         message: 'Self-audit evaluation submitted successfully.',
         overview: await this.getSelfAuditOverview(user, body.lab_id, targetYear),
      };
   }

   /**
    * Get full Stage 03 Verification Audit overview for a laboratory
    */
   async getVerificationAuditOverview(user: any, labId: string, cycleYear?: number) {
      await this.validateUserLabAccess(user, labId);

      const targetYear = cycleYear || new Date().getFullYear();

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: {
            faculty: true,
            department: true,
         },
      });

      if (!lab) {
         throw new NotFoundException('Laboratory not found');
      }

      // Check active audit cycle
      const cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: targetYear,
            },
         },
         include: {
            reaudit_requester: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
               },
            },
         },
      });

      if (!cycle) {
         const allCycles = await this.prisma.labAuditCycle.findMany({
            where: { lab_id: labId },
            include: {
               committee_decision: true,
            },
            orderBy: { cycle_year: 'desc' },
         });

         const elements = await this.prisma.starChecklistElement.findMany({
            include: {
               checklist_items: {
                  orderBy: { item_number: 'asc' },
               },
            },
            orderBy: { element_code: 'asc' },
         });

         const isUserAppointedAuditorForLab = Boolean(
            await this.prisma.starAudit.findFirst({
               where: {
                  assigned_auditor_id: user.user_id,
                  audit_cycle: {
                     lab_id: labId,
                  },
               },
            }) ||
            user.role === 'SUPER_ADMIN' ||
            user.role === 'PTJ_ADMIN'
         );

         return {
            lab: {
               lab_id: lab.lab_id,
               lab_name: lab.lab_name,
               location: lab.location,
               faculty_name: lab.faculty?.faculty_name || '',
               department_name: lab.department?.department_name || '',
            },
            available_cycles: allCycles,
            cycle: {
               audit_cycle_id: null,
               cycle_year: targetYear,
               current_stage: 'NOT_STARTED' as any,
               current_attempt: 1,
               is_sc_pass: false,
               sc_passed_at: null,
               reaudit_reason: null,
               reaudit_requested_at: null,
               reaudit_stage: null,
               reaudit_requested_by: null,
               reaudit_requester_name: null,
               started_at: null,
               completed_at: null,
            },
            self_audit: {
               audit_id: null,
               stage: AuditStage.SELF_AUDIT,
               status: 'NOT_STARTED' as any,
               submitted_at: null,
               responses: {},
               scores: [],
               star_rating: 0,
            },
            verification_audit: {
               audit_id: null,
               stage: AuditStage.VERIFICATION_AUDIT,
               status: 'NOT_STARTED' as any,
               submitted_at: null,
               assigned_auditor_id: null,
               assigned_auditor_at: null,
               assigned_auditor: null,
               responses: {},
               scores: [],
               star_rating: 0,
            },
            elements: elements.map((el) => ({
               element_id: el.element_id,
               element_code: el.element_code,
               element_name: el.element_name,
               weightage: Number(el.weightage),
               total_items: el.checklist_items.length,
               items: el.checklist_items.map((item) => ({
                  checklist_item_id: item.checklist_item_id,
                  element_id: item.element_id,
                  item_number: item.item_number,
                  sub_element_title: item.sub_element_title,
                  checklist_item: item.checklist_item,
                  expected_evidence: item.expected_evidence,
                  evidence_group_id: item.evidence_group_id,
                  self_response: null,
                  verification_response: null,
                  rtp: null,
               })),
            })),
            summary: {
               total_items: 0,
               answered_count: 0,
               unanswered_count: 0,
               is_all_answered: false,
               discrepancy_count: 0,
               rtp_count: 0,
               star_rating: 0,
            },
            has_unverified_rtps: false,
            is_appointed_auditor: isUserAppointedAuditorForLab,
         };
      }

      // 1. Fetch Stage 02: Self-Audit and its responses
      const selfAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
            },
         },
         include: {
            responses: {
               include: {
                  checklist_item: true,
                  rtp: {
                     include: {
                        responsible_user: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                        verifier: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                     },
                  },
               },
            },
            element_scores: {
               include: { element: true },
               orderBy: { element: { element_code: 'asc' } },
            },
         },
      });

      // 2. Fetch or create Stage 03: Verification Audit
      let verificationAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
         },
         include: {
            assigned_auditor: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
                  internal_user: {
                     include: {
                        faculty: true,
                        department: true,
                     },
                  },
               },
            },
            responses: {
               include: {
                  checklist_item: true,
                  rtp: {
                     include: {
                        responsible_user: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                        verifier: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                     },
                  },
               },
            },
            element_scores: {
               include: { element: true },
               orderBy: { element: { element_code: 'asc' } },
            },
         },
      });

      if (!verificationAudit) {
         verificationAudit = await this.prisma.starAudit.create({
            data: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
               status: StarAuditStatus.IN_PROGRESS,
            },
            include: {
               assigned_auditor: {
                  select: {
                     user_id: true,
                     full_name: true,
                     email: true,
                     internal_user: {
                        include: {
                           faculty: true,
                           department: true,
                        },
                     },
                  },
               },
               responses: {
                  include: {
                     checklist_item: true,
                     rtp: {
                        include: {
                           responsible_user: {
                              select: { user_id: true, full_name: true, email: true },
                           },
                           verifier: {
                              select: { user_id: true, full_name: true, email: true },
                           },
                        },
                     },
                  },
               },
               element_scores: {
                  include: { element: true },
                  orderBy: { element: { element_code: 'asc' } },
               },
            },
         });
      }

      // 3. Fetch Master Elements & Items
      const elements = await this.prisma.starChecklistElement.findMany({
         include: {
            checklist_items: {
               orderBy: { item_number: 'asc' },
            },
         },
         orderBy: { element_code: 'asc' },
      });

      // Natural sort checklist items within each element (A1, A2 ... A15)
      elements.forEach((el) => {
         el.checklist_items.sort((a, b) =>
            a.item_number.localeCompare(b.item_number, undefined, { numeric: true, sensitivity: 'base' })
         );
      });

      // Recalculate scores for verification audit if it has responses
      const verificationScoreCalc = await this.recalculateSelfAuditScores(verificationAudit.audit_id);
      let selfAuditScoreCalc = selfAudit
         ? await this.recalculateSelfAuditScores(selfAudit.audit_id)
         : { scores: [], total_contribution: 0, star_rating: 0, star_tier: '0.00 ★' };

      // Map responses for fast lookup
      let selfResponsesMap: Record<string, any> = {};
      (selfAudit?.responses || []).forEach((r) => {
         selfResponsesMap[r.checklist_item_id] = r;
      });

      let verificationResponsesMap: Record<string, any> = {};
      (verificationAudit?.responses || []).forEach((r) => {
         verificationResponsesMap[r.checklist_item_id] = r;
      });



      // Compute statistics for verification audit
      const allItems = elements.flatMap((el) => el.checklist_items);
      const totalItems = allItems.length;
      let verifiedAnsweredCount = 0;
      let verifiedYesCount = 0;
      let verifiedNoCount = 0;
      let verifiedNaCount = 0;
      let discrepancyCount = 0;

      allItems.forEach((item) => {
         const vResp = verificationResponsesMap[item.checklist_item_id];
         const sResp = selfResponsesMap[item.checklist_item_id];

         if (vResp && vResp.audit_response) {
            verifiedAnsweredCount++;
            if (vResp.audit_response === 'YES') verifiedYesCount++;
            else if (vResp.audit_response === 'NO') verifiedNoCount++;
            else if (vResp.audit_response === 'N/A') verifiedNaCount++;
         }

         if (sResp?.audit_response && vResp?.audit_response && sResp.audit_response !== vResp.audit_response) {
            discrepancyCount++;
         }
      });

      const auditorFacultyName = verificationAudit.assigned_auditor?.internal_user?.faculty?.faculty_name || '';
      const auditorDepartmentName = verificationAudit.assigned_auditor?.internal_user?.department?.department_name || '';

      const isAppointedAuditor = Boolean(
         (verificationAudit.assigned_auditor_id && verificationAudit.assigned_auditor_id === user.user_id) ||
         (await this.prisma.starAudit.findFirst({
            where: {
               assigned_auditor_id: user.user_id,
               audit_cycle: {
                  lab_id: labId,
               },
            },
         })) ||
         user.role === 'SUPER_ADMIN' ||
         user.role === 'PTJ_ADMIN'
      );

      // Fetch all cycle RTPs and history snapshots to link resolved / previous RTPs to items
      const allCycleRtps = await this.prisma.starRtp.findMany({
         where: { audit_cycle_id: cycle.audit_cycle_id },
         include: {
            responsible_user: {
               select: { user_id: true, full_name: true, email: true },
            },
            verifier: {
               select: { user_id: true, full_name: true, email: true },
            },
         },
      });

      const allCycleSnapshots = await this.prisma.starAuditHistory.findMany({
         where: { audit_cycle_id: cycle.audit_cycle_id },
      });
      const historicalRtps: any[] = [];
      allCycleSnapshots.forEach((s) => {
         if (Array.isArray(s.rtps_snapshot)) {
            historicalRtps.push(...(s.rtps_snapshot as any[]));
         }
      });

      const unverifiedRtpCount = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      const formatScoreList = (scores: any[]) =>
         (scores || []).map((s) => ({
            element_score_id: s.element_score_id,
            element_id: s.element_id,
            element_code: s.element?.element_code || s.element_code || '',
            element_name: s.element?.element_name || s.element_name || '',
            weightage: Number(s.element?.weightage ?? s.weightage ?? 0),
            total_original_list:
               s.element?.total_original_list !== undefined
                  ? Number(s.element.total_original_list)
                  : s.total_original_list !== undefined
                  ? Number(s.total_original_list)
                  : Number(s.total_list_after_deduct_na || 0) + Number(s.num_of_na || 0),
            num_of_na: Number(s.num_of_na || 0),
            total_list_after_deduct_na: Number(s.total_list_after_deduct_na || 0),
            num_yes_only: Number(s.num_yes_only || 0),
            percentage_yes: Number(s.percentage_yes || 0),
            rating: Number(s.rating || 0),
            contribution_rating: Number(s.contribution_rating || 0),
         }));

      const isVerificationAdmin = user.role === 'SUPER_ADMIN' || user.role === 'PTJ_ADMIN';
      const allCyclesWhereClause: any = { lab_id: labId };
      if (!isVerificationAdmin) {
         allCyclesWhereClause.audits = {
            some: {
               stage: AuditStage.VERIFICATION_AUDIT,
               assigned_auditor_id: user.user_id,
            },
         };
      }
      const allCycles = await this.prisma.labAuditCycle.findMany({
         where: allCyclesWhereClause,
         include: {
            committee_decision: true,
         },
         orderBy: { cycle_year: 'desc' },
      });

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         available_cycles: allCycles,
         cycle: {
            audit_cycle_id: cycle.audit_cycle_id,
            cycle_year: cycle.cycle_year,
            current_stage: cycle.current_stage,
            current_attempt: cycle.current_attempt || 1,
            is_sc_pass: cycle.is_sc_pass,
            sc_passed_at: cycle.sc_passed_at,
            reaudit_reason: cycle.reaudit_reason || null,
            reaudit_requested_at: cycle.reaudit_requested_at || null,
            reaudit_stage: cycle.reaudit_stage || null,
            reaudit_requested_by: cycle.reaudit_requested_by || null,
            reaudit_requester_name: (cycle as any).reaudit_requester?.full_name || null,
            started_at: cycle.started_at || null,
            completed_at: cycle.completed_at || null,
         },
         self_audit: {
            audit_id: selfAudit?.audit_id || null,
            stage: selfAudit?.stage || AuditStage.SELF_AUDIT,
            status: selfAudit?.status || StarAuditStatus.IN_PROGRESS,
            submitted_at: selfAudit?.submitted_at || null,
            responses: selfResponsesMap,
            scores: formatScoreList(selfAuditScoreCalc.scores),
            star_rating: selfAuditScoreCalc.star_rating,
         },
         verification_audit: {
            audit_id: verificationAudit.audit_id,
            stage: verificationAudit.stage,
            status: verificationAudit.status,
            submitted_at: verificationAudit.submitted_at,
            assigned_auditor_id: verificationAudit.assigned_auditor_id,
            assigned_auditor_at: verificationAudit.assigned_auditor_at,
            assigned_auditor: verificationAudit.assigned_auditor
               ? {
                    user_id: verificationAudit.assigned_auditor.user_id,
                    full_name: verificationAudit.assigned_auditor.full_name,
                    email: verificationAudit.assigned_auditor.email,
                    faculty_name: auditorFacultyName,
                    department_name: auditorDepartmentName,
                 }
               : null,
            responses: verificationResponsesMap,
            scores: formatScoreList(verificationScoreCalc.scores),
            star_rating: verificationScoreCalc.star_rating,
         },
         elements: elements.map((el) => ({
            element_id: el.element_id,
            element_code: el.element_code,
            element_name: el.element_name,
            weightage: Number(el.weightage),
            total_items: el.checklist_items.length,
            items: el.checklist_items.map((item) => {
               const sResp = selfResponsesMap[item.checklist_item_id] || null;
               const vResp = verificationResponsesMap[item.checklist_item_id] || null;

               const matchedRtp =
                  sResp?.rtp ||
                  vResp?.rtp ||
                  allCycleRtps.find(
                     (r) =>
                        r.audit_response_id === sResp?.audit_response_id ||
                        r.audit_response_id === vResp?.audit_response_id
                  ) ||
                  historicalRtps.find(
                     (r) =>
                        r.checklist_item_id === item.checklist_item_id ||
                        r.statement_code === item.item_number
                  ) ||
                  null;

               return {
                  checklist_item_id: item.checklist_item_id,
                  element_id: item.element_id,
                  item_number: item.item_number,
                  sub_element_title: item.sub_element_title,
                  checklist_item: item.checklist_item,
                  expected_evidence: item.expected_evidence,
                  evidence_group_id: item.evidence_group_id,
                  self_response: sResp
                     ? {
                          ...sResp,
                          rtp: sResp.rtp || matchedRtp,
                       }
                     : null,
                  verification_response: vResp
                     ? {
                          ...vResp,
                          rtp: vResp.rtp || matchedRtp,
                       }
                     : null,
               };
            }),
         })),
         summary: {
            total_items: totalItems,
            answered_count: verifiedAnsweredCount,
            unanswered_count: Math.max(0, totalItems - verifiedAnsweredCount),
            yes_count: verifiedYesCount,
            no_count: verifiedNoCount,
            na_count: verifiedNaCount,
            discrepancy_count: discrepancyCount,
            is_all_answered: totalItems > 0 && verifiedAnsweredCount === totalItems,
            is_submitted: verificationAudit.status === StarAuditStatus.SUBMITTED,
            star_rating: verificationScoreCalc.star_rating,
            self_audit_star_rating: selfAuditScoreCalc.star_rating,
         },
         is_appointed_auditor: isAppointedAuditor,
         has_unverified_rtps: unverifiedRtpCount > 0,
         unverified_rtp_count: unverifiedRtpCount,
      };
   }

   /**
    * Save draft verification audit responses
    */
   async saveVerificationAuditDraft(user: any, body: SaveVerificationAuditDraftDto) {
      await this.validateUserLabAccess(user, body.lab_id);

      const targetYear = body.cycle_year || new Date().getFullYear();
      const cycle = await this.getOrCreateAuditCycle(body.lab_id, targetYear);

      // Guard: Cannot edit verification responses if self-audit is not submitted or unverified RTPs exist
      const selfAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
            },
         },
      });

      if (selfAudit?.status !== StarAuditStatus.SUBMITTED) {
         throw new BadRequestException('Cannot perform verification audit: Laboratory self-audit has not been submitted.');
      }

      const unverifiedCount = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      if (unverifiedCount > 0) {
         throw new BadRequestException(
            `Cannot save verification audit draft: There are ${unverifiedCount} Corrective Action Plan(s) (RTP) pending verification by RFaC.`
         );
      }

      let audit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
         },
      });

      if (!audit) {
         audit = await this.prisma.starAudit.create({
            data: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
               status: StarAuditStatus.IN_PROGRESS,
            },
         });
      }

      // Upsert responses
      for (const resp of body.responses) {
         if (!resp.checklist_item_id) continue;

         const respRecord = await this.prisma.starAuditResponse.upsert({
            where: {
               audit_id_checklist_item_id: {
                  audit_id: audit.audit_id,
                  checklist_item_id: resp.checklist_item_id,
               },
            },
            update: {
               audit_response: resp.audit_response !== undefined ? resp.audit_response : undefined,
               audit_evidence_url: resp.audit_evidence_url !== undefined ? resp.audit_evidence_url : undefined,
               remark: resp.remark !== undefined ? resp.remark : undefined,
               answered_by: user.user_id,
               answered_at: new Date(),
            },
            create: {
               audit_id: audit.audit_id,
               checklist_item_id: resp.checklist_item_id,
               audit_response: resp.audit_response || null,
               audit_evidence_url: resp.audit_evidence_url || null,
               remark: resp.remark || null,
               answered_by: user.user_id,
               answered_at: new Date(),
            },
         });

         // Never create RTP from verification stage. Clean up any stray RTP if one was previously linked to this verification response.
         const existingRtp = await this.prisma.starRtp.findUnique({
            where: { audit_response_id: respRecord.audit_response_id },
         });
         if (existingRtp) {
            if (existingRtp.fix_evidence_url) {
               this.deleteFileOrUrls(existingRtp.fix_evidence_url);
            }
            await this.prisma.starRtp.delete({
               where: { rtp_id: existingRtp.rtp_id },
            });
         }
      }

      await this.recalculateSelfAuditScores(audit.audit_id);
      return this.getVerificationAuditOverview(user, body.lab_id, targetYear);
   }

   /**
    * Submit Verification Audit findings (Auditors only submit verification findings, forwards to Committee Endorsement)
    */
   async submitVerificationAudit(user: any, body: SubmitVerificationAuditDto) {
      await this.validateUserLabAccess(user, body.lab_id);
      const targetYear = body.cycle_year || new Date().getFullYear();

      // Save latest draft responses first
      await this.saveVerificationAuditDraft(user, {
         lab_id: body.lab_id,
         cycle_year: targetYear,
         responses: body.responses,
      });

      const overview = await this.getVerificationAuditOverview(user, body.lab_id, targetYear);

      if (!overview.summary.is_all_answered) {
         throw new BadRequestException(
            `All 158 checklist items must be verified before submitting. Currently ${overview.summary.unanswered_count} items remain unverified.`
         );
      }

      if (!overview.verification_audit?.audit_id || !overview.cycle?.audit_cycle_id) {
         throw new BadRequestException('Verification audit cannot be submitted for uninitiated cycle.');
      }
      const auditId = overview.verification_audit.audit_id;
      const cycleId = overview.cycle.audit_cycle_id;

      await this.prisma.$transaction(async (tx) => {
         // 1. Mark Stage 03 StarAudit as SUBMITTED
         await tx.starAudit.update({
            where: { audit_id: auditId },
            data: {
               status: StarAuditStatus.SUBMITTED,
               submitted_at: new Date(),
            },
         });

         // 2. Advance cycle to Stage 04 (COMMITTEE_DECISION)
         await tx.labAuditCycle.update({
            where: { audit_cycle_id: cycleId },
            data: {
               current_stage: AuditStage.COMMITTEE_DECISION,
            },
         });
      });

      return {
         success: true,
         message: 'Audit verification findings submitted successfully and forwarded to Stage 04 (Committee Decision).',
         overview: await this.getVerificationAuditOverview(user, body.lab_id, targetYear),
      };
   }

   /**
    * Request a re-audit for a laboratory (Super Admin only).
    * Can be requested at any stage once the audit cycle has started and before completion.
    * Compiles current responses into an immutable snapshot in StarAuditHistory,
    * resets the cycle to Stage 1 (Safety Compliance) with is_sc_pass = false,
    * increments current_attempt, and records reaudit_reason, reaudit_requested_by, reaudit_requested_at, and reaudit_stage.
    */
   async requestReaudit(user: any, body: RequestReauditDto) {
      if (user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException('Only Super Admin can request a re-audit.');
      }

      if (!body.lab_id) {
         throw new BadRequestException('Laboratory ID is required.');
      }

      if (!body.reaudit_reason || !body.reaudit_reason.trim()) {
         throw new BadRequestException('A reason for re-audit is required.');
      }

      const targetYear = body.cycle_year || new Date().getFullYear();

      const cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: body.lab_id,
               cycle_year: targetYear,
            },
         },
         include: {
            audits: {
               include: {
                  responses: {
                     include: {
                        checklist_item: true,
                        answerer: {
                           select: { user_id: true, full_name: true, email: true },
                        },
                     },
                  },
                  element_scores: true,
               },
            },
         },
      });

      if (!cycle) {
         throw new NotFoundException(`No audit cycle found for laboratory ${body.lab_id} in year ${targetYear}.`);
      }

      if (cycle.completed_at) {
         throw new BadRequestException('Cannot request re-audit on a completed audit cycle.');
      }

      const cycleId = cycle.audit_cycle_id;
      const currentAttempt = cycle.current_attempt;
      const reauditReason = body.reaudit_reason.trim();
      const currentStage = cycle.current_stage;

      await this.prisma.$transaction(async (tx) => {
         // 1. Safety Compliance Snapshot
         const masterScItems = await tx.starSafetyComplianceItem.findMany({
            orderBy: { sc_code: 'asc' },
         });

         const scResponses = await tx.starSafetyComplianceResponse.findMany({
            where: { audit_cycle_id: cycleId },
            include: {
               sc_item: true,
               rtp: {
                  include: {
                     responsible_user: { select: { user_id: true, full_name: true, email: true } },
                     verifier: { select: { user_id: true, full_name: true, email: true } },
                     revision_requester: { select: { user_id: true, full_name: true, email: true } },
                  },
               },
            },
            orderBy: { sc_item: { sc_code: 'asc' } },
         });

         const scRespMap = new Map<string, any>();
         for (const r of scResponses) {
            const itemId = r.sc_item?.sc_id || r.sc_item_id;
            if (itemId) scRespMap.set(itemId, r);
         }

         const scSnapshot = masterScItems.map((item) => {
            const r = scRespMap.get(item.sc_id);
            if (!r) {
               return {
                  sc_response_id: null,
                  sc_id: item.sc_id,
                  sc_code: item.sc_code || '',
                  sc_item: item.sc_item || '',
                  sc_item_en: item.sc_item_en || '',
                  is_violate: null,
                  evidence_url: null,
                  remark: null,
                  submitted_at: null,
                  rtp: null,
               };
            }
            return {
               sc_response_id: r.sc_response_id,
               sc_id: item.sc_id,
               sc_code: item.sc_code || r.sc_item?.sc_code || '',
               sc_item: item.sc_item || r.sc_item?.sc_item || '',
               sc_item_en: item.sc_item_en || r.sc_item?.sc_item_en || '',
               is_violate: r.is_violate,
               evidence_url: r.evidence_url,
               remark: r.remark,
               submitted_at: r.submitted_at || cycle.sc_submitted_at || cycle.sc_passed_at || null,
               rtp: r.rtp ? this.formatRtp(r.rtp, item, r) : null,
            };
         });

         // 2. Self-Audit Snapshot
         const selfAudit = cycle.audits.find((a) => a.stage === AuditStage.SELF_AUDIT);
         const saSnapshot = (selfAudit?.responses || []).map((r) => ({
            checklist_item_id: r.checklist_item_id,
            item_number: r.checklist_item?.item_number || '',
            checklist_item: r.checklist_item?.checklist_item || '',
            response: r.audit_response,
            evidence_url: r.audit_evidence_url,
            remark: r.remark,
            answered_by: r.answerer?.full_name || null,
            answered_at: r.answered_at,
            submitted_at: selfAudit?.submitted_at || r.answered_at || null,
         }));

         // 3. Verification Audit Snapshot
         // Only capture verification snapshot if verification audit was reached or exists with responses
         const verificationAudit = cycle.audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT);
         const isVerificationReached =
            currentStage === AuditStage.VERIFICATION_AUDIT ||
            currentStage === AuditStage.COMMITTEE_DECISION ||
            Boolean(verificationAudit?.responses && verificationAudit.responses.length > 0);

         let vaSnapshot: any[] = [];
         if (isVerificationReached) {
            const verificationResponseMap = new Map<string, any>();
            for (const vr of verificationAudit?.responses || []) {
               verificationResponseMap.set(vr.checklist_item_id, vr);
            }

            // Use self-audit items as the base so all 158 items appear in the snapshot
            const saItems = selfAudit?.responses || [];
            vaSnapshot = saItems.map((sr) => {
               const vr = verificationResponseMap.get(sr.checklist_item_id);
               return {
                  checklist_item_id: sr.checklist_item_id,
                  item_number: sr.checklist_item?.item_number || '',
                  checklist_item: sr.checklist_item?.checklist_item || '',
                  self_response: {
                     audit_response: sr.audit_response || null,
                     audit_evidence_url: sr.audit_evidence_url || null,
                     remark: sr.remark || null,
                     answered_by: sr.answerer?.full_name || null,
                     answered_at: sr.answered_at || null,
                  },
                  verification_response: vr
                     ? {
                          audit_response: vr.audit_response || null,
                          audit_evidence_url: vr.audit_evidence_url || null,
                          remark: vr.remark || null,
                          answered_by: vr.answerer?.full_name || null,
                          answered_at: vr.answered_at || null,
                       }
                     : null,
               };
            });
         }

         // 4. Scores Snapshot
         const scoresToSnapshot = (verificationAudit?.element_scores?.length ? verificationAudit.element_scores : selfAudit?.element_scores) || [];

         // 5. All RTPs for this cycle
         const cycleRtps = await tx.starRtp.findMany({
            where: { audit_cycle_id: cycleId },
            include: {
               sc_response: {
                  include: {
                     sc_item: true,
                     submitter: { select: { user_id: true, full_name: true, email: true } },
                  },
               },
               audit_response: {
                  include: {
                     checklist_item: true,
                     answerer: { select: { user_id: true, full_name: true, email: true } },
                  },
               },
               responsible_user: { select: { user_id: true, full_name: true, email: true } },
               verifier: { select: { user_id: true, full_name: true, email: true } },
               revision_requester: { select: { user_id: true, full_name: true, email: true } },
            },
         });
         const formattedRtps = cycleRtps.map((r) => this.formatRtp(r));

         // 6. Calculate Star Rating if available
         let attemptStarRating: number | null = null;
         if (scoresToSnapshot.length > 0) {
            const totalScore = scoresToSnapshot.reduce((acc, curr) => acc + Number(curr.contribution_rating || 0), 0);
            attemptStarRating = Math.round(totalScore * 100) / 100;
         }

         // 7. Save Attempt Snapshot to StarAuditHistory
         await tx.starAuditHistory.create({
            data: {
               audit_cycle_id: cycleId,
               attempt: currentAttempt,
               reaudit_reason: reauditReason,
               reaudit_stage: currentStage,
               reaudit_requested_at: new Date(),
               self_audit_submitted: selfAudit?.status === StarAuditStatus.SUBMITTED,
               verification_submitted: verificationAudit?.status === StarAuditStatus.SUBMITTED,
               star_rating: attemptStarRating,
               sc_snapshot: scSnapshot,
               self_audit_snapshot: saSnapshot,
               verification_snapshot: vaSnapshot.length > 0 ? (vaSnapshot as any) : undefined,
               scores_snapshot: scoresToSnapshot.length > 0 ? (scoresToSnapshot as any) : undefined,
               rtps_snapshot: formattedRtps,
               submitted_by: user.user_id,
               submitted_at: new Date(),
            },
         });

         // 8. Re-open previous audits to IN_PROGRESS so data is preserved for lab to revise
         if (selfAudit) {
            await tx.starAudit.update({
               where: { audit_id: selfAudit.audit_id },
               data: {
                  status: StarAuditStatus.IN_PROGRESS,
                  submitted_at: null,
               },
            });
         }

         if (verificationAudit) {
            await tx.starAudit.update({
               where: { audit_id: verificationAudit.audit_id },
               data: {
                  status: StarAuditStatus.IN_PROGRESS,
                  submitted_at: null,
               },
            });
         }

         // Reset submitted_at on SC responses so attempt starts as unsubmitted revision
         await tx.starSafetyComplianceResponse.updateMany({
            where: { audit_cycle_id: cycleId },
            data: {
               submitted_at: null,
            },
         });

         // 9. Reset cycle to Stage 1 (SAFETY_COMPLIANCE), is_sc_pass = false, sc_passed_at = null, sc_submitted_at = null, increment attempt
         await tx.labAuditCycle.update({
            where: { audit_cycle_id: cycleId },
            data: {
               current_stage: AuditStage.SAFETY_COMPLIANCE,
               current_attempt: currentAttempt + 1,
               is_sc_pass: false,
               sc_passed_at: null,
               sc_submitted_at: null,
               reaudit_reason: reauditReason,
               reaudit_requested_by: user.user_id,
               reaudit_requested_at: new Date(),
               reaudit_stage: currentStage,
            },
         });
      });

      return {
         success: true,
         message: `Re-audit requested successfully for attempt ${currentAttempt}. Cycle reset to Stage 1 (Safety Compliance).`,
         reaudit_reason: reauditReason,
         new_attempt: currentAttempt + 1,
      };
   }

   /**
    * Get historical audit snapshot records for a laboratory
    */
   async getAuditHistory(user: any, labId: string, cycleYear?: number) {
      await this.validateUserLabAccess(user, labId);
      const targetYear = cycleYear || new Date().getFullYear();

      const cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: targetYear,
            },
         },
         include: {
            history_snapshots: {
               orderBy: { attempt: 'desc' },
               include: {
                  submitter: {
                     select: { user_id: true, full_name: true, email: true },
                  },
               },
            },
         },
      });

      if (!cycle) {
         return { current_attempt: 1, snapshots: [] };
      }

      return {
         current_attempt: cycle.current_attempt,
         snapshots: cycle.history_snapshots,
      };
   }

   /**
    * Get eligible auditors for cross-Faculty verification audit.
    * Strictly filters out auditors from the same PTj/Faculty as the target lab and lab admins of this lab.
    */
   async getEligibleAuditors(user: any, labId: string) {
      const isRfacOrAdmin =
         user.role === 'SUPER_ADMIN' ||
         user.role === 'PTJ_ADMIN' ||
         user.role === 'RFAC_CHAIR' ||
         user.role === 'RFAC_SECRETARIAT' ||
         user.role === 'RFAC_REVIEWER';

      if (!isRfacOrAdmin) {
         throw new ForbiddenException('Only RFaC administrators can view eligible auditors.');
      }

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: { faculty: true, department: true },
      });

      if (!lab) {
         throw new NotFoundException(`Laboratory ${labId} not found`);
      }

      // Find all active internal users who are designated lab admins
      const users = await this.prisma.user.findMany({
         where: {
            is_active: true,
            internal_user: {
               isNot: null,
            },
            OR: [
               { role: { role_name: 'LAB_ADMIN' } },
               { internal_user: { lab_admins: { some: {} } } },
            ],
         },
         include: {
            role: true,
            internal_user: {
               include: {
                  faculty: true,
                  department: true,
                  lab_admins: {
                     include: {
                        lab: {
                           include: {
                              faculty: true,
                              department: true,
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: { full_name: 'asc' },
      });

      // Filter out users who are lab admins for this lab (conflict of interest)
      // and determine their effective outside faculty
      const eligible = users
         .map((u) => {
            const isLabAdmin =
               u.role?.role_name === 'LAB_ADMIN' ||
               Boolean(u.internal_user?.lab_admins && u.internal_user.lab_admins.length > 0);
            if (!isLabAdmin) return null;

            // Check conflict of interest: candidate is not a lab admin for this target lab
            const isTargetLabAdmin = u.internal_user?.lab_admins?.some((la) => la.lab_id === labId);
            if (isTargetLabAdmin) return null;

            // Check if user administers lab(s) outside the target lab's faculty
            const managedOutsideLab = u.internal_user?.lab_admins?.find(
               (la) => la.lab?.faculty_id && la.lab.faculty_id !== lab.faculty_id
            );
            const isInternalFacultyOutside =
               u.internal_user?.faculty_id && u.internal_user.faculty_id !== lab.faculty_id;

            if (!managedOutsideLab && !isInternalFacultyOutside) {
               return null;
            }

            const facultyId = managedOutsideLab?.lab?.faculty_id || u.internal_user?.faculty_id || '';
            const facultyName =
               managedOutsideLab?.lab?.faculty?.faculty_name ||
               u.internal_user?.faculty?.faculty_name ||
               'Cross-Faculty';
            const departmentName =
               managedOutsideLab?.lab?.department?.department_name ||
               u.internal_user?.department?.department_name ||
               '';

            return {
               user_id: u.user_id,
               full_name: u.full_name,
               email: u.email,
               staff_id: u.internal_user?.matric_or_staff_id || '',
               role_name: u.role.role_name,
               faculty_id: facultyId,
               faculty_name: facultyName,
               department_name: departmentName,
            };
         })
         .filter((u): u is NonNullable<typeof u> => u !== null);

      const currentYear = new Date().getFullYear();
      const existingVa = await this.prisma.starAudit.findFirst({
         where: {
            stage: AuditStage.VERIFICATION_AUDIT,
            audit_cycle: {
               lab_id: labId,
               cycle_year: currentYear,
            },
         },
         include: {
            responses: {
               where: {
                  audit_response: { not: null },
               },
               select: { audit_response_id: true },
            },
         },
      });
      const answeredCount = existingVa?.responses?.length || 0;
      const isSubmitted = existingVa?.status === StarAuditStatus.SUBMITTED;

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            faculty_id: lab.faculty_id,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         auditors: eligible,
         current_assigned_auditor_id: existingVa?.assigned_auditor_id || null,
         answered_count: answeredCount,
         is_submitted: isSubmitted,
      };
   }

   /**
    * Assign a Cross-Faculty Auditor for Stage 03 Verification Audit.
    * Enforces:
    * 1. Appointed by RFaC
    * 2. Cross-Faculty rule (Auditor silang PTj / Faculty)
    * 3. Prerequisite: Self-Audit submitted and all RTPs verified
    */
   async assignVerificationAuditor(user: any, labId: string, dto: AssignAuditorDto) {
      const isRfacOrAdmin =
         user.role === 'SUPER_ADMIN' ||
         user.role === 'PTJ_ADMIN' ||
         user.role === 'RFAC_CHAIR' ||
         user.role === 'RFAC_SECRETARIAT' ||
         user.role === 'RFAC_REVIEWER';

      if (!isRfacOrAdmin) {
         throw new ForbiddenException('Only RFaC administrators can assign verification auditors.');
      }

      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: { faculty: true },
      });

      if (!lab) {
         throw new NotFoundException(`Laboratory ${labId} not found`);
      }

      const currentYear = new Date().getFullYear();
      const cycle = await this.getOrCreateAuditCycle(labId, currentYear);

      // Prerequisite check: SC + SA completed, and all RTPs verified
      const selfAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
            },
         },
      });

      if (!selfAudit || selfAudit.status !== StarAuditStatus.SUBMITTED) {
         throw new BadRequestException('Self-audit must be submitted before assigning a verification auditor.');
      }

      const allRtps = await this.prisma.starRtp.findMany({
         where: { audit_cycle_id: cycle.audit_cycle_id },
      });

      const unverifiedRtps = allRtps.filter((r) => r.status !== StarRtpStatus.VERIFIED);
      if (unverifiedRtps.length > 0) {
         throw new BadRequestException(
            `All RTPs must be verified before assigning an auditor (${unverifiedRtps.length} unverified RTPs remaining).`
         );
      }

      // Fetch existing verification audit if any
      const existingAudit = await this.prisma.starAudit.findUnique({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
         },
         include: {
            responses: true,
         },
      });

      // Guard: Cannot re-assign or unassign if verification has already been submitted to the Committee
      if (existingAudit?.status === StarAuditStatus.SUBMITTED) {
         throw new BadRequestException('Cannot re-assign auditor: Verification has already been submitted to the Committee.');
      }

      // If auditor_user_id is null/empty, unassign the auditor and reset any draft responses
      if (!dto.auditor_user_id) {
         if (existingAudit) {
            // Delete draft evidence files
            for (const r of existingAudit.responses) {
               if (r.audit_evidence_url) {
                  this.deleteFileOrUrls(r.audit_evidence_url);
               }
            }
            await this.prisma.starAuditResponse.deleteMany({
               where: { audit_id: existingAudit.audit_id },
            });
            await this.prisma.starElementScore.deleteMany({
               where: { audit_id: existingAudit.audit_id },
            });
         }

         await this.prisma.starAudit.updateMany({
            where: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
            data: {
               assigned_auditor_id: null,
               assigned_auditor_at: null,
               status: StarAuditStatus.IN_PROGRESS,
               submitted_at: null,
            },
         });

         return {
            success: true,
            message: 'Verification auditor unassigned successfully. Draft verification responses have been reset.',
            verification_audit: null,
         };
      }

      // Validate candidate auditor exists and satisfies cross-faculty rule
      const auditorUser = await this.prisma.user.findUnique({
         where: { user_id: dto.auditor_user_id },
         include: {
            role: true,
            internal_user: {
               include: {
                  faculty: true,
                  department: true,
                  lab_admins: {
                     include: {
                        lab: {
                           include: {
                              faculty: true,
                              department: true,
                           },
                        },
                     },
                  },
               },
            },
         },
      });

      if (!auditorUser || !auditorUser.internal_user) {
         throw new NotFoundException('Selected auditor user was not found.');
      }

      const isLabAdmin =
         auditorUser.role?.role_name === 'LAB_ADMIN' ||
         Boolean(auditorUser.internal_user.lab_admins && auditorUser.internal_user.lab_admins.length > 0);
      if (!isLabAdmin) {
         throw new BadRequestException('Selected auditor must be a designated laboratory administrator (Lab Admin).');
      }

      const isTargetLabAdmin = auditorUser.internal_user.lab_admins?.some((la) => la.lab_id === labId);
      if (isTargetLabAdmin) {
         throw new BadRequestException('Conflict of Interest: Auditor is a designated administrator for this laboratory.');
      }

      const managedOutsideLab = auditorUser.internal_user.lab_admins?.find(
         (la) => la.lab?.faculty_id && la.lab.faculty_id !== lab.faculty_id
      );
      const isInternalFacultyOutside =
         auditorUser.internal_user.faculty_id &&
         auditorUser.internal_user.faculty_id !== lab.faculty_id;

      if (!managedOutsideLab && !isInternalFacultyOutside) {
         throw new BadRequestException(
            `Cross-Faculty Violation: Auditor must come from a different Faculty than the laboratory under audit (${lab.faculty?.faculty_name || 'Current Faculty'}).`
         );
      }

      // If auditor is being changed to a new user and there are existing draft responses, reset them
      if (existingAudit && existingAudit.assigned_auditor_id && existingAudit.assigned_auditor_id !== auditorUser.user_id) {
         for (const r of existingAudit.responses) {
            if (r.audit_evidence_url) {
               this.deleteFileOrUrls(r.audit_evidence_url);
            }
         }
         await this.prisma.starAuditResponse.deleteMany({
            where: { audit_id: existingAudit.audit_id },
         });
         await this.prisma.starElementScore.deleteMany({
            where: { audit_id: existingAudit.audit_id },
         });
      }

      // Upsert StarAudit for VERIFICATION_AUDIT
      const verificationAudit = await this.prisma.starAudit.upsert({
         where: {
            audit_cycle_id_stage: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
         },
         update: {
            assigned_auditor_id: auditorUser.user_id,
            assigned_auditor_at: new Date(),
            status: StarAuditStatus.IN_PROGRESS,
            submitted_at: null,
         },
         create: {
            audit_cycle_id: cycle.audit_cycle_id,
            stage: AuditStage.VERIFICATION_AUDIT,
            assigned_auditor_id: auditorUser.user_id,
            assigned_auditor_at: new Date(),
            status: StarAuditStatus.IN_PROGRESS,
         },
         include: {
            assigned_auditor: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
                  internal_user: {
                     include: {
                        faculty: true,
                        department: true,
                     },
                  },
               },
            },
         },
      });

      // Ensure cycle current_stage is VERIFICATION_AUDIT only if Self-Audit is submitted and all RTPs are verified
      const remainingUnverified = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            status: { not: StarRtpStatus.VERIFIED },
         },
      });

      if (selfAudit?.status === StarAuditStatus.SUBMITTED && remainingUnverified === 0) {
         await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: { current_stage: AuditStage.VERIFICATION_AUDIT },
         });
      }

      const auditorFacultyName =
         managedOutsideLab?.lab?.faculty?.faculty_name ||
         auditorUser.internal_user?.faculty?.faculty_name ||
         '';
      const auditorDepartmentName =
         managedOutsideLab?.lab?.department?.department_name ||
         auditorUser.internal_user?.department?.department_name ||
         '';

      return {
         success: true,
         message: 'Cross-Faculty auditor assigned successfully.',
         verification_audit: {
            audit_id: verificationAudit.audit_id,
            stage: verificationAudit.stage,
            status: verificationAudit.status,
            assigned_auditor_id: verificationAudit.assigned_auditor_id,
            assigned_auditor_at: verificationAudit.assigned_auditor_at,
            assigned_auditor: verificationAudit.assigned_auditor
               ? {
                    user_id: verificationAudit.assigned_auditor.user_id,
                    full_name: verificationAudit.assigned_auditor.full_name,
                    email: verificationAudit.assigned_auditor.email,
                    faculty_name: auditorFacultyName,
                    department_name: auditorDepartmentName,
                 }
               : null,
         },
      };
   }

   /**
    * Get all verification audits assigned to the current user across all cycles (active and past).
    */
   async getMyAssignedAudits(user: any) {
      const audits = await this.prisma.starAudit.findMany({
         where: {
            assigned_auditor_id: user.user_id,
            stage: AuditStage.VERIFICATION_AUDIT,
         },
         include: {
            audit_cycle: {
               include: {
                  lab: {
                     include: {
                        faculty: true,
                        department: true,
                     },
                  },
                  rtps: {
                     where: {
                        status: { not: StarRtpStatus.VERIFIED },
                     },
                     select: { rtp_id: true },
                  },
                  audits: {
                     where: {
                        stage: AuditStage.SELF_AUDIT,
                     },
                     select: {
                        status: true,
                        submitted_at: true,
                     },
                  },
               },
            },
         },
         orderBy: [
            { audit_cycle: { cycle_year: 'desc' } },
            { assigned_auditor_at: 'desc' },
         ],
      });

      // Deduplicate so only 1 record appears per assigned laboratory (prioritizing active/pending cycle)
      const labMap = new Map<string, (typeof audits)[0]>();
      for (const a of audits) {
         const labId = a.audit_cycle.lab.lab_id;
         if (!labMap.has(labId)) {
            labMap.set(labId, a);
         } else {
            const existing = labMap.get(labId)!;
            const existingIsSubmitted = existing.status === StarAuditStatus.SUBMITTED;
            const currentIsPending = a.status !== StarAuditStatus.SUBMITTED;
            if (existingIsSubmitted && currentIsPending) {
               labMap.set(labId, a);
            }
         }
      }
      const uniqueAudits = Array.from(labMap.values());

      return uniqueAudits.map((a) => {
         const lab = a.audit_cycle.lab;
         const unverifiedRtps = a.audit_cycle.rtps || [];
         const selfAudit = a.audit_cycle.audits?.[0] || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const hasUnverifiedRtps = unverifiedRtps.length > 0;
         const isVerificationReady = isSelfAuditSubmitted && !hasUnverifiedRtps && a.audit_cycle.current_stage === AuditStage.VERIFICATION_AUDIT;
         const currentAttempt = a.audit_cycle.current_attempt || 1;

         // Determine verification lifecycle status
         const isReauditInProgress =
            currentAttempt > 1 &&
            !isVerificationReady &&
            a.status !== StarAuditStatus.SUBMITTED &&
            a.audit_cycle.current_stage !== AuditStage.COMMITTEE_DECISION;

         const verificationStatus: 'PENDING' | 'VERIFIED' | 'RE_AUDIT' =
            a.status === StarAuditStatus.SUBMITTED
               ? 'VERIFIED'
               : isReauditInProgress
                  ? 'RE_AUDIT'
                  : 'PENDING';

         return {
            audit_id: a.audit_id,
            stage: a.stage,
            status: a.status,
            verification_status: verificationStatus,
            assigned_auditor_at: a.assigned_auditor_at,
            submitted_at: a.submitted_at,
            cycle_year: a.audit_cycle.cycle_year,
            current_stage: a.audit_cycle.current_stage,
            current_attempt: currentAttempt,
            has_unverified_rtps: hasUnverifiedRtps,
            unverified_rtp_count: unverifiedRtps.length,
            is_self_audit_submitted: isSelfAuditSubmitted,
            is_verification_ready: isVerificationReady,
            is_reaudit_in_progress: isReauditInProgress,
            lab: {
               lab_id: lab.lab_id,
               lab_name: lab.lab_name,
               location: lab.location,
               faculty_name: lab.faculty?.faculty_name || '',
               department_name: lab.department?.department_name || '',
            },
         };
      });
   }
}
