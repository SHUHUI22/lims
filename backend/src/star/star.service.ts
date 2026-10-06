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
import { AuditStage, StarRtpStatus, StarAuditStatus, AuditOutcome } from '@prisma/client';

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
   async getUserLabs(user: any) {
      const currentYear = new Date().getFullYear();

      let labs: any[] = [];

      if (user.role === 'SUPER_ADMIN') {
         labs = await this.prisma.laboratory.findMany({
            include: {
               faculty: true,
               department: true,
               audit_cycles: {
                  where: { cycle_year: currentYear },
                  include: {
                     audits: true,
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
                  where: { cycle_year: currentYear },
                  include: {
                     audits: true,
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
                  where: { cycle_year: currentYear },
                  include: {
                     audits: true,
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });
      }

      return labs.map((lab) => {
         const activeCycle = lab.audit_cycles?.[0] || null;
         const audits = activeCycle?.audits || [];
         const selfAudit = audits.find((a) => a.stage === AuditStage.SELF_AUDIT) || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const verificationAudit = audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT) || null;
         const isVerificationSubmitted = verificationAudit?.status === StarAuditStatus.SUBMITTED;

         return {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty: lab.faculty?.faculty_name || '',
            department: lab.department?.department_name || '',
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
            cycle_year: currentYear,
            current_stage: activeCycle?.current_stage || AuditStage.SAFETY_COMPLIANCE,
            is_sc_pass: Boolean(
               activeCycle?.is_sc_pass ||
               activeCycle?.sc_passed_at ||
               (activeCycle && activeCycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
            ),
            sc_passed_at: activeCycle?.sc_passed_at || null,
            audit_cycle_id: activeCycle?.audit_cycle_id || null,
            is_self_audit_submitted: isSelfAuditSubmitted,
            is_verification_submitted: isVerificationSubmitted,
            assigned_auditor_id: verificationAudit?.assigned_auditor_id || selfAudit?.assigned_auditor_id || null,
            current_attempt: activeCycle?.current_attempt || 1,
            return_reason: verificationAudit?.return_reason || null,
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
         orderBy: { cycle_year: 'desc' },
      });

      const pastCycleMap = new Map<string, any>();
      for (const pc of allPastCycles) {
         if (!pastCycleMap.has(pc.lab_id)) {
            const isCompleted = pc.current_stage === AuditStage.COMMITTEE_ENDORSEMENT || Boolean(pc.completed_at);
            const rating = isCompleted ? 6 : pc.is_sc_pass ? 5 : 4;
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
         const currentStage = activeCycle?.current_stage || AuditStage.SAFETY_COMPLIANCE;
         const isScPass = Boolean(activeCycle?.is_sc_pass);

         if (isScPass) {
            scPassedCount++;
         }

         if (currentStage === AuditStage.SAFETY_COMPLIANCE) stageBreakdown.stage_1_safety_compliance++;
         else if (currentStage === AuditStage.SELF_AUDIT) stageBreakdown.stage_2_self_audit++;
         else if (currentStage === AuditStage.VERIFICATION_AUDIT) stageBreakdown.stage_3_verification_audit++;
         else if (currentStage === AuditStage.COMMITTEE_ENDORSEMENT) stageBreakdown.stage_4_committee_endorsement++;

         const rtps = activeCycle?.rtps || [];
         const scResponses = activeCycle?.sc_responses || [];
         const audits = activeCycle?.audits || [];

         const selfAudit = audits.find((a) => a.stage === AuditStage.SELF_AUDIT) || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;

         const verificationAudit = audits.find((a) => a.stage === AuditStage.VERIFICATION_AUDIT) || null;
         const isVerificationSubmitted = verificationAudit?.status === StarAuditStatus.SUBMITTED;
         const labRtpTotal = rtps.length;
         const labRtpOpen = rtps.filter((r) => r.status === StarRtpStatus.OPEN).length;
         const labRtpCompleted = rtps.filter((r) => r.status === StarRtpStatus.COMPLETED).length;
         const labRtpVerified = rtps.filter((r) => r.status === StarRtpStatus.VERIFIED).length;

         const isScSubmitted =
            isScPass ||
            Boolean(activeCycle?.sc_passed_at) ||
            currentStage !== AuditStage.SAFETY_COMPLIANCE;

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
            sc_passed_at: activeCycle?.sc_passed_at || null,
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
               if (allRtpsVerified && noAuditorAssigned) {
                  stage2ReadyToAssign++;
               }
            } else {
               stage2InProgress++;
            }

            if (lab.current_stage === AuditStage.VERIFICATION_AUDIT || lab.current_stage === AuditStage.COMMITTEE_ENDORSEMENT) {
               if (lab.verification_stats?.is_verified) {
                  stage3Verified++;
               } else {
                  stage3Pending++;
               }
            }

            if (lab.current_stage === AuditStage.COMMITTEE_ENDORSEMENT) {
               stage4Pending++;
            }
         }
      }

      // Star Tier Distribution (1 to 6 Stars)
      const starDistribution = {
         six_star: 0,
         five_star: 0,
         four_star: 0,
         three_star: 0,
         one_two_star: 0,
         in_progress: 0,
      };

      for (const lab of labRows) {
         const rating = lab.latest_past_achievement?.star_rating;
         if (rating === 6) {
            starDistribution.six_star++;
         } else if (rating === 5) {
            starDistribution.five_star++;
         } else if (rating === 4) {
            starDistribution.four_star++;
         } else if (rating === 3) {
            starDistribution.three_star++;
         } else if (rating === 2 || rating === 1) {
            starDistribution.one_two_star++;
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

         const roleName = resp.submitter?.role?.role_name;
         const isFlaggedByRfac = Boolean(
            resp.is_violate &&
            (roleName === 'SUPER_ADMIN' ||
               roleName === 'PTJ_ADMIN' ||
               roleName === 'RFAC_CHAIR' ||
               roleName === 'RFAC_SECRETARIAT' ||
               roleName === 'RFAC_REVIEWER' ||
               resp.remark?.includes('Flagged as violation by RFaC'))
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
         cycle?.is_sc_pass ||
         cycle?.sc_passed_at ||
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

      return {
         cycle: {
            audit_cycle_id: cycle?.audit_cycle_id || null,
            cycle_year: cycleYear,
            current_stage: cycle?.current_stage || AuditStage.SAFETY_COMPLIANCE,
            current_attempt: cycle?.current_attempt || 1,
            is_sc_pass: Boolean(cycle?.is_sc_pass || cycle?.sc_passed_at),
            sc_passed_at: cycle?.sc_passed_at || null,
            is_sc_submitted: isScSubmitted,
         },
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
            is_sc_pass: Boolean(cycle?.is_sc_pass || cycle?.sc_passed_at || isScSubmitted),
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
                 outcome: verificationAudit.outcome,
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

         const existingRoleName = existing?.submitter?.role?.role_name;
         const isExistingRfacFlag = Boolean(
            existing &&
            existing.is_violate === true &&
            (existingRoleName === 'SUPER_ADMIN' ||
               existingRoleName === 'PTJ_ADMIN' ||
               existingRoleName === 'RFAC_CHAIR' ||
               existingRoleName === 'RFAC_SECRETARIAT' ||
               existingRoleName === 'RFAC_REVIEWER' ||
               existing.remark?.includes('Flagged as violation by RFaC'))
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

         // Prevent lab users / PIC from overriding or removing an RFaC auditor flag
         if (isExistingRfacFlag && !isRfacOrAdmin) {
            targetIsViolate = true;
            targetSubmittedBy = existing?.submitted_by || user.user_id;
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
               submitted_at: new Date(),
            },
            create: {
               audit_cycle_id: cycle.audit_cycle_id,
               sc_item_id: item.sc_item_id,
               is_violate: targetIsViolate,
               evidence_url: item.evidence_url || null,
               remark: targetRemark,
               submitted_by: user.user_id,
               submitted_at: new Date(),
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
      if (openScRtpsCount > 0) {
         if (cycle.current_stage === AuditStage.SAFETY_COMPLIANCE && !cycle.sc_passed_at) {
            await this.prisma.labAuditCycle.update({
               where: { audit_cycle_id: cycle.audit_cycle_id },
               data: {
                  is_sc_pass: false,
               },
            });
         }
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

      const violations = dto.responses.filter((r) => r.is_violate === true);

      // Check if all violations have COMPLETED or VERIFIED RTPs
      const openScRtps = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: cycle.audit_cycle_id,
            sc_response_id: { not: null },
            status: StarRtpStatus.OPEN,
         },
      });

      let updatedCycle = cycle;

      if (violations.length === 0 || openScRtps === 0) {
         // Zero tolerance passed or all violations resolved via RTP!
         updatedCycle = await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: {
               is_sc_pass: true,
               sc_passed_at: new Date(),
               current_stage:
                  cycle.current_stage === AuditStage.SAFETY_COMPLIANCE
                     ? AuditStage.SELF_AUDIT
                     : cycle.current_stage,
            },
         });
      } else {
         // Has unresolved violations -> remains unpassed until RTPs are completed
         updatedCycle = await this.prisma.labAuditCycle.update({
            where: { audit_cycle_id: cycle.audit_cycle_id },
            data: {
               is_sc_pass: false,
               sc_passed_at: null,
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
            department: {
               include: {
                  users: {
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
         if (admin.user?.user) {
            staffMap.set(admin.user.user.user_id, {
               user_id: admin.user.user.user_id,
               full_name: admin.user.user.full_name,
               email: admin.user.user.email,
               staff_id: admin.user.matric_or_staff_id,
               role: 'LAB_ADMIN',
            });
         }
      }

      for (const deptUser of lab.department?.users || []) {
         if (deptUser.user && !staffMap.has(deptUser.user.user_id)) {
            staffMap.set(deptUser.user.user_id, {
               user_id: deptUser.user.user_id,
               full_name: deptUser.user.full_name,
               email: deptUser.user.email,
               staff_id: deptUser.matric_or_staff_id,
               role: 'STAFF',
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

      // Check if ALL SC RTPs for this cycle are now COMPLETED or VERIFIED
      const remainingOpenScRtps = await this.prisma.starRtp.count({
         where: {
            audit_cycle_id: rtp.audit_cycle_id,
            sc_response_id: { not: null },
            status: StarRtpStatus.OPEN,
         },
      });

      if (remainingOpenScRtps === 0) {
         const cycle = await this.prisma.labAuditCycle.findUnique({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const scResponseCount = await this.prisma.starSafetyComplianceResponse.count({
            where: { audit_cycle_id: rtp.audit_cycle_id },
         });

         const totalMaster = await this.prisma.starSafetyComplianceItem.count();

         // Only update pass status & timestamp if the cycle was ALREADY submitted previously
         // (e.g. RFaC flagged a violation post-submission).
         // If still in unsubmitted draft mode, the lab MUST submit manually via "Submit Safety Compliance".
         const isAlreadySubmitted = Boolean(
            cycle && (cycle.sc_passed_at || cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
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
      }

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
            cycle && (cycle.sc_passed_at || cycle.current_stage !== AuditStage.SAFETY_COMPLIANCE)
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
                  outcome: null,
                  return_reason: null,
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
         },
      });

      // Filter for past cycles (prior to current cycle)
      const pastCycles = cycles
         .filter((c) => c.cycle_year < currentYear)
         .map((c) => {
            // Compute realistic tier info based on cycle stage/data
            const isCompleted = c.current_stage === AuditStage.COMMITTEE_ENDORSEMENT || Boolean(c.completed_at);
            const rating = isCompleted ? 6 : c.is_sc_pass ? 5 : 4;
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
               overall_score: rating === 6 ? 94.5 : rating === 5 ? 86.0 : rating === 4 ? 74.0 : 65.0,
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
      let cycle = await this.prisma.labAuditCycle.findUnique({
         where: {
            lab_id_cycle_year: {
               lab_id: labId,
               cycle_year: targetYear,
            },
         },
      });

      if (!cycle) {
         cycle = await this.prisma.labAuditCycle.create({
            data: {
               lab_id: labId,
               cycle_year: targetYear,
               current_stage: AuditStage.SAFETY_COMPLIANCE,
               is_sc_pass: false,
               current_attempt: 1,
            },
         });
      }

      const isScPassed = Boolean(
         cycle?.is_sc_pass ||
         cycle?.sc_passed_at ||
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
      let audit = await this.prisma.starAudit.findUnique({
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
         audit = await this.prisma.starAudit.create({
            data: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.SELF_AUDIT,
               status: StarAuditStatus.IN_PROGRESS,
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
      const scoreCalculation = await this.recalculateSelfAuditScores(audit.audit_id);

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

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         cycle: {
            audit_cycle_id: cycle.audit_cycle_id,
            cycle_year: cycle.cycle_year,
            current_stage: cycle.current_stage,
            current_attempt: cycle.current_attempt || 1,
            is_sc_pass: cycle.is_sc_pass,
            sc_passed_at: cycle.sc_passed_at,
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
                 outcome: verificationAudit.outcome,
                 return_reason: verificationAudit.return_reason || null,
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
         cycle.sc_passed_at ||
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
                  outcome: null,
                  return_reason: null,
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
      });

      if (!cycle) {
         throw new NotFoundException(`No active audit cycle found for laboratory in year ${targetYear}.`);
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
      } else if (cycle.current_stage === AuditStage.VERIFICATION_AUDIT && verificationAudit.status === StarAuditStatus.SUBMITTED) {
         verificationAudit = await this.prisma.starAudit.update({
            where: { audit_id: verificationAudit.audit_id },
            data: {
               status: StarAuditStatus.IN_PROGRESS,
               outcome: null,
               return_reason: null,
               submitted_at: null,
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
         verificationAudit.assigned_auditor_id && verificationAudit.assigned_auditor_id === user.user_id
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

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            location: lab.location,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         cycle: {
            audit_cycle_id: cycle.audit_cycle_id,
            cycle_year: cycle.cycle_year,
            current_stage: cycle.current_stage,
            current_attempt: cycle.current_attempt || 1,
            is_sc_pass: cycle.is_sc_pass,
            sc_passed_at: cycle.sc_passed_at,
         },
         self_audit: {
            audit_id: selfAudit?.audit_id || null,
            stage: selfAudit?.stage || AuditStage.SELF_AUDIT,
            status: selfAudit?.status || StarAuditStatus.IN_PROGRESS,
            submitted_at: selfAudit?.submitted_at || null,
            responses: selfResponsesMap,
            scores: selfAuditScoreCalc.scores,
            star_rating: selfAuditScoreCalc.star_rating,
         },
         verification_audit: {
            audit_id: verificationAudit.audit_id,
            stage: verificationAudit.stage,
            status: verificationAudit.status,
            outcome: verificationAudit.outcome,
            return_reason: verificationAudit.return_reason || null,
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
            scores: verificationScoreCalc.scores,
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
            outcome: verificationAudit.outcome,
            return_reason: verificationAudit.return_reason || null,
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
    * Submit Stage 03 Verification Audit evaluation with explicit auditor recommendation
    */
   async submitVerificationAudit(user: any, body: SubmitVerificationAuditDto) {
      await this.validateUserLabAccess(user, body.lab_id);

      const targetYear = body.cycle_year || new Date().getFullYear();
      await this.saveVerificationAuditDraft(user, body);

      const overview = await this.getVerificationAuditOverview(user, body.lab_id, targetYear);

      if (!overview.summary.is_all_answered) {
         throw new BadRequestException(
            `All 158 checklist items must be verified before submitting. Currently ${overview.summary.unanswered_count} items remain unverified.`
         );
      }

      if (!body.recommendation) {
         throw new BadRequestException('An explicit auditor recommendation is required before submission.');
      }

      const isProceed = body.recommendation === 'PROCEED_TO_COMMITTEE';
      const isReturn = body.recommendation === 'RETURN_TO_LAB';

      if (!isProceed && !isReturn) {
         throw new BadRequestException('Invalid recommendation. Please select either "Proceed to committee" or "Return to lab".');
      }

      if (isReturn && (!body.return_reason || !body.return_reason.trim())) {
         throw new BadRequestException('A reason for returning to lab is required when recommending Return to Lab.');
      }

      const outcome = isProceed ? AuditOutcome.VERIFIED : AuditOutcome.FAILED;
      const returnReason = isReturn ? body.return_reason?.trim() : null;
      const auditId = overview.verification_audit.audit_id;
      const cycleId = overview.cycle.audit_cycle_id;

      await this.prisma.$transaction(async (tx) => {
         const currentCycle = await tx.labAuditCycle.findUniqueOrThrow({
            where: { audit_cycle_id: cycleId },
         });
         const currentAttempt = currentCycle.current_attempt;

         if (outcome === AuditOutcome.FAILED) {
            // 1. Compile immutable snapshots for current attempt
            // Safety Compliance Snapshot
            const scResponses = await tx.starSafetyComplianceResponse.findMany({
               where: { audit_cycle_id: cycleId },
               include: {
                  sc_item: true,
               },
               orderBy: { sc_item: { sc_code: 'asc' } },
            });

            const scSnapshot = scResponses.map((r) => ({
               sc_response_id: r.sc_response_id,
               sc_id: r.sc_item?.sc_id || r.sc_item_id,
               sc_code: r.sc_item?.sc_code || '',
               sc_item: r.sc_item?.sc_item || '',
               sc_item_en: r.sc_item?.sc_item_en || '',
               is_violate: r.is_violate,
               evidence_url: r.evidence_url,
               remark: r.remark,
               submitted_at: r.submitted_at || r.updated_at || r.created_at || currentCycle.sc_passed_at,
            }));

            // Self-Audit Snapshot
            const saResponses = overview.elements.flatMap((el) =>
               el.items.map((it) => ({
                  checklist_item_id: it.checklist_item_id,
                  item_number: it.item_number,
                  checklist_item: it.checklist_item,
                  response: it.self_response,
               }))
            );

            // Verification Audit Snapshot
            const vaResponses = overview.elements.flatMap((el) =>
               el.items.map((it) => ({
                  checklist_item_id: it.checklist_item_id,
                  item_number: it.item_number,
                  checklist_item: it.checklist_item,
                  self_response: it.self_response,
                  verification_response: it.verification_response,
               }))
            );

            // Fetch all current RTPs for this cycle with full details
            const cycleRtps = await tx.starRtp.findMany({
               where: { audit_cycle_id: cycleId },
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
                  responsible_user: { select: { user_id: true, full_name: true, email: true } },
                  verifier: { select: { user_id: true, full_name: true, email: true } },
                  revision_requester: { select: { user_id: true, full_name: true, email: true } },
               },
            });

            const formattedRtps = cycleRtps.map((r) => this.formatRtp(r));

            // Save Unified Attempt Snapshot (1 row per attempt)
            await tx.starAuditHistory.create({
               data: {
                  audit_cycle_id: cycleId,
                  attempt: currentAttempt,
                  outcome: AuditOutcome.FAILED,
                  return_reason: returnReason,
                  star_rating: overview.summary.star_rating,
                  sc_snapshot: scSnapshot,
                  self_audit_snapshot: saResponses,
                  verification_snapshot: vaResponses,
                  scores_snapshot: overview.verification_audit.scores,
                  rtps_snapshot: formattedRtps,
                  submitted_by: user.user_id,
                  submitted_at: new Date(),
               },
            });

            // 2. Mark Stage 03 StarAudit as SUBMITTED with outcome FAILED and return_reason
            await tx.starAudit.update({
               where: { audit_id: auditId },
               data: {
                  status: StarAuditStatus.SUBMITTED,
                  submitted_at: new Date(),
                  outcome: AuditOutcome.FAILED,
                  return_reason: returnReason,
               },
            });

            // 3. Re-open Self-Audit (Stage 02) to IN_PROGRESS while preserving live responses & RTPs
            if (overview.self_audit.audit_id) {
               await tx.starAudit.update({
                  where: { audit_id: overview.self_audit.audit_id },
                  data: {
                     status: StarAuditStatus.IN_PROGRESS,
                     submitted_at: null,
                  },
               });
            }

            // 4. Reset cycle to Stage 01 (Safety Compliance) for re-audit and increment attempt counter
            await tx.labAuditCycle.update({
               where: { audit_cycle_id: cycleId },
               data: {
                  current_stage: AuditStage.SAFETY_COMPLIANCE,
                  is_sc_pass: false,
                  sc_passed_at: null,
                  current_attempt: currentAttempt + 1,
               },
            });
         } else {
            // PROCEED TO COMMITTEE (VERIFIED)
            await tx.starAudit.update({
               where: { audit_id: auditId },
               data: {
                  status: StarAuditStatus.SUBMITTED,
                  submitted_at: new Date(),
                  outcome: AuditOutcome.VERIFIED,
                  return_reason: null,
               },
            });

            await tx.labAuditCycle.update({
               where: { audit_cycle_id: cycleId },
               data: {
                  current_stage: AuditStage.COMMITTEE_ENDORSEMENT,
               },
            });
         }
      });

      return {
         success: true,
         outcome: outcome,
         return_reason: returnReason,
         message:
            outcome === AuditOutcome.VERIFIED
               ? 'Audit verification submitted successfully and forwarded to Stage 04 (Committee Decision).'
               : 'Audit verification submitted with recommendation to return to laboratory for re-audit.',
         overview: await this.getVerificationAuditOverview(user, body.lab_id, targetYear),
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

      // Find all active internal users
      const users = await this.prisma.user.findMany({
         where: {
            is_active: true,
            internal_user: {
               isNot: null,
            },
            role: {
               role_name: {
                  in: [
                     'STAFF',
                     'PTJ_ADMIN',
                     'SUPER_ADMIN',
                     'LAB_ADMIN',
                     'RFAC_REVIEWER',
                     'RFAC_SECRETARIAT',
                     'RFAC_CHAIR',
                     'RESEARCHER',
                  ],
               },
            },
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

      return {
         lab: {
            lab_id: lab.lab_id,
            lab_name: lab.lab_name,
            faculty_id: lab.faculty_id,
            faculty_name: lab.faculty?.faculty_name || '',
            department_name: lab.department?.department_name || '',
         },
         auditors: eligible,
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

      // If auditor_user_id is null/empty, unassign the auditor
      if (!dto.auditor_user_id) {
         await this.prisma.starAudit.updateMany({
            where: {
               audit_cycle_id: cycle.audit_cycle_id,
               stage: AuditStage.VERIFICATION_AUDIT,
            },
            data: {
               assigned_auditor_id: null,
               assigned_auditor_at: null,
               status: StarAuditStatus.IN_PROGRESS,
               outcome: null,
            },
         });

         return {
            success: true,
            message: 'Verification auditor unassigned successfully.',
            verification_audit: null,
         };
      }

      // Validate candidate auditor exists and satisfies cross-faculty rule
      const auditorUser = await this.prisma.user.findUnique({
         where: { user_id: dto.auditor_user_id },
         include: {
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
            outcome: verificationAudit.outcome,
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
    * Get all verification audits assigned to the current user.
    */
   async getMyAssignedAudits(user: any) {
      const currentYear = new Date().getFullYear();
      const audits = await this.prisma.starAudit.findMany({
         where: {
            assigned_auditor_id: user.user_id,
            stage: AuditStage.VERIFICATION_AUDIT,
            audit_cycle: {
               cycle_year: currentYear,
            },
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
         orderBy: { assigned_auditor_at: 'desc' },
      });

      return audits.map((a) => {
         const lab = a.audit_cycle.lab;
         const unverifiedRtps = a.audit_cycle.rtps || [];
         const selfAudit = a.audit_cycle.audits?.[0] || null;
         const isSelfAuditSubmitted = selfAudit?.status === StarAuditStatus.SUBMITTED;
         const hasUnverifiedRtps = unverifiedRtps.length > 0;
         const isVerificationReady = isSelfAuditSubmitted && !hasUnverifiedRtps && a.audit_cycle.current_stage === AuditStage.VERIFICATION_AUDIT;
         const currentAttempt = a.audit_cycle.current_attempt || 1;

         // If the cycle is on Attempt 2+ and verification is not ready, outcome reflects FAILED (re-audit in progress)
         const effectiveOutcome =
            currentAttempt > 1 &&
            !isVerificationReady &&
            a.status !== StarAuditStatus.SUBMITTED &&
            a.audit_cycle.current_stage !== AuditStage.COMMITTEE_ENDORSEMENT
               ? ('FAILED' as const)
               : a.outcome;

         return {
            audit_id: a.audit_id,
            stage: a.stage,
            status: a.status,
            outcome: effectiveOutcome,
            assigned_auditor_at: a.assigned_auditor_at,
            submitted_at: a.submitted_at,
            cycle_year: a.audit_cycle.cycle_year,
            current_stage: a.audit_cycle.current_stage,
            current_attempt: currentAttempt,
            has_unverified_rtps: hasUnverifiedRtps,
            unverified_rtp_count: unverifiedRtps.length,
            is_self_audit_submitted: isSelfAuditSubmitted,
            is_verification_ready: isVerificationReady,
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

