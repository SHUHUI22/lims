import {
   BadRequestException,
   Injectable,
   NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService, type InAppMessage } from '../notification/notification.service';
import { MockUmService } from '../mock-um/mock-um.service';
import { CreateCreditApplicationDto } from './dto/create-credit-application.dto';
import { ReviewCreditApplicationDto, ReviewDecision } from './dto/review-credit-application.dto';
import { Prisma, StageReviewStatus } from '@prisma/client';

@Injectable()
export class CreditApplicationService {
   constructor(
      private readonly prisma: PrismaService,
      private readonly notificationService: NotificationService,
      private readonly mockUmService: MockUmService,
   ) {}

   // In-app notification and email to every active Super Admin, e.g. when a setup gap blocks a submission.
   // Sending runs in the background: a failed email must not change the applicant's answer.
   private async notifySuperAdmins(
      inAppMessage: InAppMessage,
      emailSubject: string,
      emailContent: string,
      footerText: string,
   ) {
      const superAdmins = await this.prisma.user.findMany({
         where: { role: { role_name: 'SUPER_ADMIN' }, is_active: true },
         select: { user_id: true },
      });

      for (const admin of superAdmins) {
         this.notificationService
            .createCreditNotification(admin.user_id, inAppMessage, emailSubject, emailContent, footerText)
            .catch((err) => {
               console.error(`Failed to notify Super Admin ${admin.user_id} (${inAppMessage.code}):`, err);
            });
      }
   }

   async apply(userId: string, dto: CreateCreditApplicationDto) {
      // 1. Fetch applicant user with role and internal_user info
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         include: {
            role: true,
            internal_user: {
               include: {
                  faculty: true,
                  department: {
                     include: {
                        faculty: true,
                     },
                  },
               },
            },
         },
      });

      if (!user) {
         throw new NotFoundException({ code: 'user_not_found' });
      }

      // 2. Fetch active credit rule for this user category
      const creditRule = await this.prisma.creditRule.findFirst({
         where: { user_category: user.role.role_name as any },
      });

      if (!creditRule) {
         throw new BadRequestException({
            code: 'no_credit_rule',
            message: 'No credit policy rule configured for your user category.',
         });
      }

      // Validate requested amount against maximum limit
      const maxLimit = Number(creditRule.max_credit_limit);
      if (dto.requested_amount > maxLimit) {
         throw new BadRequestException({
            code: 'amount_exceeds_limit',
            message: `Requested amount exceeds maximum allowed limit of RM ${maxLimit.toFixed(2)}.`,
         });
      }

      // 3. Fetch current active academic period matching the rule's validity type
      const targetPeriodType =
         creditRule.validity_type === 'ACADEMIC_YEAR' ? 'ACADEMIC_YEAR' : 'SEMESTER';

      let activePeriod = await this.prisma.academicPeriod.findFirst({
         where: {
            status: 'ACTIVE',
            period_type: targetPeriodType,
         },
      });

      // Fallback to any active period if the specific period_type is not yet configured
      if (!activePeriod) {
         activePeriod = await this.prisma.academicPeriod.findFirst({
            where: { status: 'ACTIVE' },
         });
      }

      // No active period: the application limit and the credit's expiry both depend on one,
      // so block the submission and tell the Super Admin to set one up
      if (!activePeriod) {
         await this.notifySuperAdmins(
            {
               text: 'No active academic period is set. A credit application was blocked.',
               code: 'credit_no_active_period_blocked',
            },
            'LIMS Notification: No Active Academic Period',
            'No active academic period is set. A credit application was blocked. Please set up and activate an academic period in Credit Configuration.',
            'You can log in to the LIMS portal to manage academic periods.',
         );
         throw new BadRequestException({
            code: 'no_active_academic_period',
            message:
               'Your application cannot be submitted because no active academic period is set. Please contact the administrator or try again later.',
         });
      }

      // 4. Validate application limit for validity period
      const existingCount = await this.prisma.creditApplication.count({
         where: {
            user_id: userId,
            academic_period_id: activePeriod.period_id,
            status: { not: 'REJECTED' },
         },
      });

      if (existingCount >= creditRule.max_application) {
         throw new BadRequestException({
            code: 'max_applications_reached',
            message: `You have reached the maximum allowed applications (${creditRule.max_application}) for the active period.`,
         });
      }

      // 4a. Check if applicant already has a pending application
      const pendingApp = await this.prisma.creditApplication.findFirst({
         where: {
            user_id: userId,
            status: 'PENDING',
         },
      });

      if (pendingApp) {
         throw new BadRequestException({
            code: 'pending_application_exists',
            message:
               'You already have a credit application pending review. Please wait for it to be reviewed before submitting another.',
         });
      }

      // 4b. Check if applicant still has an active remaining credit balance
      const creditBalance = await this.prisma.creditBalance.findUnique({
         where: { user_id: userId },
      });

      const approvedApps = await this.prisma.creditApplication.findMany({
         where: {
            user_id: userId,
            status: 'APPROVED',
         },
         select: {
            approved_amount: true,
            requested_amount: true,
         },
      });

      const totalApprovedFromApps = approvedApps.reduce(
         (sum, app) =>
            sum + Number(app.approved_amount ?? app.requested_amount),
         0,
      );

      const totalApproved = Math.max(
         creditBalance
            ? Math.max(
                 Number(creditBalance.total_approved),
                 Number(creditBalance.balance),
              )
            : 0,
         totalApprovedFromApps,
      );

      const creditBookings = await this.prisma.booking.findMany({
         where: {
            user_id: userId,
            booking_method: 'CREDIT',
            status: { in: ['APPROVED', 'COMPLETED', 'NO_SHOW'] },
         },
         select: { cost: true },
      });

      const totalDeducted = creditBookings.reduce(
         (sum, b) => sum + Number(b.cost),
         0,
      );
      const remainingCredit = Math.max(totalApproved - totalDeducted, 0);

      let isCreditExpired = false;
      if (creditBalance?.valid_until) {
         const endOfDay = new Date(creditBalance.valid_until);
         endOfDay.setHours(23, 59, 59, 999);
         isCreditExpired = new Date().getTime() > endOfDay.getTime();
      }

      if (remainingCredit > 0 && !isCreditExpired) {
         throw new BadRequestException({
            code: 'has_remaining_balance',
            message: `You cannot apply for credit while you have an active balance of RM ${remainingCredit.toFixed(2)}.`,
         });
      }

      // 5. Find approval workflow matching applicant's role
      const workflowRole = await this.prisma.approvalWorkflowApplicantRole.findFirst({
         where: { applicant_role_id: user.role_id },
         include: {
            workflow: {
               include: {
                  stages: {
                     orderBy: { stage_order: 'asc' },
                     include: {
                        approvers: {
                           include: {
                              approver_user: true,
                           },
                        },
                     },
                  },
               },
            },
         },
      });

      const userFacultyName =
         user.internal_user?.faculty?.faculty_name ||
         user.internal_user?.department?.faculty?.faculty_name ||
         '';
      const userDepartmentName =
         user.internal_user?.department?.department_name ||
         '';

      // 6. Pre-validate required approver configuration for applicant's faculty / department
      const workflow = workflowRole?.workflow;
      const workflowCode =
         workflow?.workflow_code ||
         (user.role.role_name === 'UG_STUDENT'
            ? 'STUDENT_UG'
            : user.role.role_name === 'STAFF'
            ? 'STAFF'
            : 'STUDENT_PG');

      // A student's first approval stage is their supervisor, so a student must name one (CreditOverview requires it too)
      if (workflowCode.startsWith('STUDENT') && !dto.supervisor_email) {
         throw new BadRequestException({ code: 'supervisor_required' });
      }

      const workflowLabel =
         workflowCode === 'STUDENT_UG'
            ? 'Undergraduate Student'
            : workflowCode === 'STUDENT_PG'
            ? 'Postgraduate Student'
            : workflowCode === 'STUDENT'
            ? 'Student'
            : 'Staff';
      const stages = workflow?.stages || [];
      const totalStages = stages.length;

      const missingStageOrders: number[] = [];

      if (!workflow || stages.length === 0) {
         missingStageOrders.push(1);
      } else {
         for (const stage of stages) {
            const order = stage.stage_order;
            const isStudentStage1 = workflowCode.startsWith('STUDENT') && order === 1;
            const isFinalStage = order === totalStages || order === 3;

            // Student Stage 1 is nominated directly by student.
            // Final Stage (Stage 3) is handled centrally by RFaC.
            if (isStudentStage1 || isFinalStage) {
               continue;
            }

            // Intermediate stages (Student Stage 2, Staff Stage 1, Staff Stage 2)
            // MUST have an approver configured:
            // 1. Department-specific approver matching applicant's department
            // 2. Or faculty-wide approver (where department_name is null/empty)
            const hasApprover = userFacultyName
               ? stage.approvers.some((a) => {
                    const matchesFaculty =
                       a.faculty_name.toLowerCase() === userFacultyName.toLowerCase();
                    if (!matchesFaculty || !a.approver_user_id) return false;

                    const hasSpecificDept = Boolean(a.department_name);
                    if (hasSpecificDept) {
                       return (
                          Boolean(userDepartmentName) &&
                          a.department_name!.toLowerCase() === userDepartmentName.trim().toLowerCase()
                       );
                    }
                    // Faculty-wide approver covers all departments in that faculty
                    return true;
                 })
               : false;

            if (!hasApprover) {
               missingStageOrders.push(order);
            }
         }
      }

      if (missingStageOrders.length > 0) {
         const facultyDisplay = userFacultyName
            ? userFacultyName.trim().toLowerCase().startsWith('faculty of')
               ? userFacultyName.trim()
               : `Faculty of ${userFacultyName.trim()}`
            : 'The applicant faculty';
         const inAppMessage = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow. A submission attempt was blocked.`;
         const emailSubject = 'LIMS Notification: Missing Credit Approver Configuration';
         const emailContent = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow. A submission attempt was blocked. Please review and complete the approver configuration for the affected stage(s).`;
         const footerText = 'You can log in to the LIMS portal to view more details and manage approval configuration.';

         await this.notifySuperAdmins(
            {
               text: inAppMessage,
               code: 'credit_missing_approver_blocked',
               params: { faculty: facultyDisplay, workflow: workflowCode.toLowerCase() },
            },
            emailSubject,
            emailContent,
            footerText,
         );

         throw new BadRequestException({
            code: 'missing_approver_configuration',
            message:
               'Your application cannot be submitted because one or more required approvers for your faculty are not configured. Please contact the administrator or try again later.',
         });
      }

      // 7. Create application in transaction
      const createdApp = await this.prisma.$transaction(async (tx) => {
         const application = await tx.creditApplication.create({
            data: {
               user_id: userId,
               credit_rule_id: creditRule.config_id,
               academic_period_id: activePeriod.period_id,
               project_title: dto.project_title,
               requested_amount: new Prisma.Decimal(dto.requested_amount),
               rule_limit_at_submission: creditRule.max_credit_limit,
               justification: dto.justification,
               supervisor_name: dto.supervisor_name || null,
               supervisor_email: dto.supervisor_email || null,
               status: 'PENDING',
            },
         });

         // Pre-resolve supervisor user for Stage 1 if supervisor email is provided
         let resolvedSupervisorUserId: string | null = null;
         const normalizedSupervisorEmail = dto.supervisor_email?.toLowerCase();
         if (normalizedSupervisorEmail) {
            let supervisorUser = await tx.user.findFirst({
               where: { email: { equals: normalizedSupervisorEmail, mode: 'insensitive' } },
            });

            if (!supervisorUser) {
               let staffRole = await tx.role.findUnique({
                  where: { role_name: 'STAFF' },
               });
               if (!staffRole) {
                  staffRole = await tx.role.create({
                     data: { role_name: 'STAFF' },
                  });
               }

               const allStaff = await this.mockUmService.getStaffList();
               const dirStaff = allStaff.find(
                  (s) => s.email.toLowerCase() === normalizedSupervisorEmail,
               );
               const fullName =

                  dirStaff?.full_name || dto.supervisor_name || 'Academic Supervisor';

               supervisorUser = await tx.user.create({
                  data: {
                     email: normalizedSupervisorEmail,
                     full_name: fullName,
                     role_id: staffRole.role_id,
                     is_active: true,
                  },
               });

               let facultyId: string | null = null;
               let departmentId: string | null = null;

               if (dirStaff?.faculty_name) {
                  const faculty = await tx.faculty.findFirst({
                     where: { faculty_name: { equals: dirStaff.faculty_name, mode: 'insensitive' } },
                  });
                  facultyId = faculty?.faculty_id || null;
               }

               if (dirStaff?.department_name) {
                  const dept = await tx.department.findFirst({
                     where: { department_name: { equals: dirStaff.department_name, mode: 'insensitive' } },
                  });
                  departmentId = dept?.department_id || null;
                  if (!facultyId && dept?.faculty_id) {
                     facultyId = dept.faculty_id;
                  }
               }

               const matricOrStaffId = dirStaff?.matric_or_staff_id || normalizedSupervisorEmail;
               await tx.internalUser.create({
                  data: {
                     user_id: supervisorUser.user_id,
                     matric_or_staff_id: matricOrStaffId,
                     position: dirStaff?.position || 'Staff',
                     faculty_id: facultyId,
                     department_id: departmentId,
                  },
               }).catch(() => null);
            }

            resolvedSupervisorUserId = supervisorUser.user_id;
         }

         // Create stage reviews
         if (workflowRole?.workflow.stages.length) {
            for (let i = 0; i < workflowRole.workflow.stages.length; i++) {
               const stage = workflowRole.workflow.stages[i];
               const stageOrder = stage.stage_order;
               const isFirstStage = i === 0;

               let assignedApproverId: string | null = null;
               let stageStatus: StageReviewStatus = isFirstStage ? 'PENDING' : 'WAITING';
               let stageRemarks: string | null = null;
               let stageDecidedAt: Date | null = null;

               // Student Stage 1: Assign resolved supervisor
               if (workflowRole.workflow.workflow_code.startsWith('STUDENT') && stageOrder === 1) {
                  assignedApproverId = resolvedSupervisorUserId;
               } else {
                  // Find approver matching department first, then faculty-wide
                  const deptApprover = userDepartmentName
                     ? stage.approvers.find(
                          (a) =>
                             a.faculty_name.toLowerCase() === userFacultyName.toLowerCase() &&
                             a.department_name &&
                             a.department_name.toLowerCase() === userDepartmentName.trim().toLowerCase()
                       )
                     : null;
                  const facultyApprover = stage.approvers.find(
                     (a) =>
                        a.faculty_name.toLowerCase() === userFacultyName.toLowerCase() &&
                        !a.department_name
                  );
                  assignedApproverId = deptApprover?.approver_user_id || facultyApprover?.approver_user_id || null;

                  // Escalation / Auto-skip if student supervisor is also configured as Stage 2 approver (e.g. HOD)
                  if (
                     workflowRole.workflow.workflow_code.startsWith('STUDENT') &&
                     stageOrder === 2 &&
                     resolvedSupervisorUserId &&
                     assignedApproverId === resolvedSupervisorUserId
                  ) {
                     const isUg =
                        workflowRole.workflow.workflow_code === 'STUDENT_UG' ||
                        user.role.role_name === 'UG_STUDENT';
                     const preferredPosition = isUg ? 'DEPUTY_DEAN_UG' : 'DEPUTY_DEAN_PG';

                     // Try to escalate strictly to Deputy Dean (UG or PG depending on applicant)
                     let escalatedApprover = stage.approvers.find(
                        (a) =>
                           a.faculty_name.toLowerCase() === userFacultyName.toLowerCase() &&
                           a.approver_position_code === preferredPosition &&
                           a.approver_user_id &&
                           a.approver_user_id !== resolvedSupervisorUserId
                     );

                     if (!escalatedApprover) {
                        const foundInDb = await tx.approvalStageApprover.findFirst({
                           where: {
                              faculty_name: { equals: userFacultyName, mode: 'insensitive' },
                              approver_position_code: preferredPosition,
                              approver_user_id: { not: resolvedSupervisorUserId },
                           },
                        });
                        if (foundInDb?.approver_user_id) {
                           escalatedApprover = foundInDb as any;
                        }
                     }

                     if (escalatedApprover?.approver_user_id) {
                        // Successfully escalated to Deputy Dean (UG/PG)
                        assignedApproverId = escalatedApprover.approver_user_id;
                     } else {
                        // No Deputy Dean (UG/PG) configured: Auto-skip Stage 2
                        stageStatus = 'SKIPPED';
                        stageRemarks = 'Skipped: Same approver as Stage 1';
                        stageDecidedAt = new Date();
                        assignedApproverId = null;
                     }
                  }
               }

               await tx.creditApplicationStageReview.create({
                  data: {
                     credit_application_id: application.credit_application_id,
                     stage_id: stage.stage_id,
                     stage_order: stageOrder,
                     assigned_approver_id: assignedApproverId,
                     status: stageStatus,
                     remarks: stageRemarks,
                     decided_at: stageDecidedAt,
                  },
               });
            }
         } else {
            // Fallback default 3 stages if no workflow mapped
            for (let order = 1; order <= 3; order++) {
               await tx.creditApplicationStageReview.create({
                  data: {
                     credit_application_id: application.credit_application_id,
                     stage_order: order,
                     assigned_approver_id: order === 1 ? resolvedSupervisorUserId : null,
                     status: order === 1 ? 'PENDING' : 'WAITING',
                  },
               });
            }
         }

         return this.getApplicationDetails(application.credit_application_id, tx);
      });

      // Dispatch notification to Stage 1 Approver asynchronously
      try {
         if (createdApp) {
            const stage1Review = await this.prisma.creditApplicationStageReview.findFirst({
               where: {
                  credit_application_id: createdApp.credit_application_id,
                  stage_order: 1,
               },
            });

            const recipientUserIds = new Set<string>();
            if (stage1Review?.assigned_approver_id) {
               recipientUserIds.add(stage1Review.assigned_approver_id);
            }

            if (recipientUserIds.size === 0 && stage1Review?.stage_id && userFacultyName) {
               const stageApprovers = await this.prisma.approvalStageApprover.findMany({
                  where: {
                     stage_id: stage1Review.stage_id,
                     faculty_name: { equals: userFacultyName, mode: 'insensitive' },
                  },
               });
               const deptApprover = userDepartmentName
                  ? stageApprovers.find(
                       (a) =>
                          a.department_name &&
                          a.department_name.toLowerCase() === userDepartmentName.trim().toLowerCase() &&
                          a.approver_user_id
                    )
                  : null;
               const facultyApprover = stageApprovers.find(
                  (a) => !a.department_name && a.approver_user_id
               );
               const resolvedApproverId = deptApprover?.approver_user_id || facultyApprover?.approver_user_id;
               if (resolvedApproverId) {
                  recipientUserIds.add(resolvedApproverId);
               }
            }

            if (recipientUserIds.size === 0 && stage1Review?.stage_order === 3) {
               const superAdmins = await this.prisma.user.findMany({
                  where: { role: { role_name: 'SUPER_ADMIN' }, is_active: true },
                  select: { user_id: true },
               });
               for (const sa of superAdmins) {
                  recipientUserIds.add(sa.user_id);
               }
            }

            const rawId = createdApp.credit_application_id;
            const shortAppId = rawId.length > 8 ? `${rawId.substring(0, 8)}…` : rawId;
            const applicantName = user.full_name;

            for (const approverUserId of recipientUserIds) {
               await this.notificationService.createCreditNotification(
                  approverUserId,
                  {
                     text: `Credit application (ID: ${shortAppId}) by ${applicantName} is now awaiting your review at Stage 1.`,
                     code: 'credit_awaiting_review',
                     params: { appId: shortAppId, applicant: applicantName, stage: 1 },
                  },
                  `LIMS Notification: Credit Application Awaiting Your Review`,
                  `A credit application (ID: ${shortAppId}) submitted by ${applicantName} is now awaiting your review at Stage 1.`
               );
            }
         }
      } catch (notifErr) {
         console.error('Failed to send stage 1 application notification:', notifErr);
      }

      return createdApp;
   }

   async getMyApplications(userId: string) {
      const applications = await this.prisma.creditApplication.findMany({
         where: { user_id: userId },
         orderBy: { submitted_at: 'desc' },
         include: {
            academic_period: true,
            credit_rule: true,
            stage_reviews: {
               orderBy: { stage_order: 'asc' },
               include: {
                  assigned_approver: {
                     select: {
                        user_id: true,
                        full_name: true,
                        email: true,
                        stage_approvers: { select: { stage_id: true, approver_position_code: true } },
                     },
                  },
               },
            },
         },
      });

      return applications.map((app) => this.formatApplicationResponse(app));
   }

   async getPendingApprovals(userId: string) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         include: { role: true },
      });

      if (!user) {
         throw new NotFoundException({ code: 'user_not_found' });
      }

      const isSuperAdmin = user.role.role_name === 'SUPER_ADMIN';

      const orConditions: any[] = [
         { assigned_approver_id: userId },
      ];

      // If user is Super Admin / RFaC, they can ONLY review Stage 3 (Final Stage).
      // Intermediate stages (Stage 1 or Stage 2) must NOT be approvable by Super Admin!
      if (isSuperAdmin) {
         orConditions.push({
            assigned_approver_id: null,
            stage_order: 3,
         });
      }

      // Find stage reviews that are PENDING and assigned to this user
      const pendingReviews = await this.prisma.creditApplicationStageReview.findMany({
         where: {
            status: 'PENDING',
            credit_application: {
               status: 'PENDING',
            },
            OR: orConditions,
         },
         include: {
            credit_application: {
               include: {
                  user: {
                     select: {
                        user_id: true,
                        full_name: true,
                        email: true,
                        contact_number: true,
                        role: { select: { role_name: true } },
                        internal_user: {
                           select: {
                              matric_or_staff_id: true,
                              position: true,
                              faculty: { select: { faculty_name: true } },
                              department: { select: { department_name: true } },
                           },
                        },
                     },
                  },
                  academic_period: true,
                  credit_rule: true,
                  stage_reviews: {
                     orderBy: { stage_order: 'asc' },
                     include: {
                        assigned_approver: {
                           select: {
                              user_id: true,
                              full_name: true,
                              email: true,
                              stage_approvers: { select: { stage_id: true, approver_position_code: true } },
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: { created_at: 'desc' },
      });

      return pendingReviews.map((pr) => ({
         review_id: pr.review_id,
         stage_order: pr.stage_order,
         status: pr.status,
         application: this.formatApplicationResponse(pr.credit_application),
      }));
   }

   async getMyDecisions(userId: string) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         include: { role: true },
      });

      if (!user) {
         throw new NotFoundException({ code: 'user_not_found' });
      }

      // Find stage reviews that this user has DECIDED (status is APPROVED or REJECTED)
      const decidedReviews = await this.prisma.creditApplicationStageReview.findMany({
         where: {
            status: { in: ['APPROVED', 'REJECTED'] },
            assigned_approver_id: userId,
         },
         include: {
            credit_application: {
               include: {
                  user: {
                     select: {
                        user_id: true,
                        full_name: true,
                        email: true,
                        contact_number: true,
                        role: { select: { role_name: true } },
                        internal_user: {
                           select: {
                              matric_or_staff_id: true,
                              position: true,
                              faculty: { select: { faculty_name: true } },
                              department: { select: { department_name: true } },
                           },
                        },
                     },
                  },
                  academic_period: true,
                  credit_rule: true,
                  stage_reviews: {
                     orderBy: { stage_order: 'asc' },
                     include: {
                        assigned_approver: {
                           select: {
                              user_id: true,
                              full_name: true,
                              email: true,
                              stage_approvers: { select: { stage_id: true, approver_position_code: true } },
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: { decided_at: 'desc' },
      });

      // Deduplicate applications in case of multiple reviews on the same app
      const seenAppIds = new Set<string>();
      const applications: any[] = [];

      for (const r of decidedReviews) {
         if (!seenAppIds.has(r.credit_application.credit_application_id)) {
            seenAppIds.add(r.credit_application.credit_application_id);
            applications.push(this.formatApplicationResponse(r.credit_application));
         }
      }

      return applications;
   }

   async reviewStage(applicationId: string, reviewerUserId: string, dto: ReviewCreditApplicationDto) {
      const application = await this.prisma.creditApplication.findUnique({
         where: { credit_application_id: applicationId },
         include: {
            stage_reviews: {
               orderBy: { stage_order: 'asc' },
               include: { assigned_approver: true },
            },
            credit_rule: true,
            academic_period: true,
            user: {
               include: {
                  role: true,
                  internal_user: {
                     include: {
                        faculty: true,
                        department: { include: { faculty: true } },
                     },
                  },
               },
            },
         },
      });

      if (!application) {
         throw new NotFoundException({ code: 'application_not_found' });
      }

      if (application.status !== 'PENDING') {
         throw new BadRequestException({
            code: 'application_already_finalized',
            message: `Application is already ${application.status.toLowerCase()}.`,
         });
      }

      // Find current active pending stage
      const currentReview = application.stage_reviews.find((r) => r.status === 'PENDING');
      if (!currentReview) {
         throw new BadRequestException({ code: 'no_pending_stage' });
      }

      const reviewer = await this.prisma.user.findUnique({
         where: { user_id: reviewerUserId },
         include: { role: true },
      });
      if (!reviewer) {
         throw new NotFoundException({ code: 'reviewer_not_found' });
      }

      if (application.user_id === reviewerUserId) {
         throw new BadRequestException({
            code: 'cannot_approve_own_application',
            message: 'You cannot review or approve your own credit application.',
         });
      }

      // Verify that reviewer is authorized to review the current active stage
      const isReviewerSuperAdmin = reviewer.role.role_name === 'SUPER_ADMIN';
      const isAssigned = currentReview.assigned_approver_id === reviewerUserId;
      const isRfacFinal = (currentReview.stage_order === 3 || currentReview.stage_order === application.stage_reviews.length) && isReviewerSuperAdmin;

      if (!isAssigned && !isRfacFinal) {
         throw new BadRequestException({
            code: 'unauthorized_stage_review',
            message: 'You are not authorized to review the current active stage of this application. Central Administrators cannot review on behalf of Stage 1 or Stage 2 approvers.',
         });
      }

      if (dto.decision === ReviewDecision.APPROVED && isRfacFinal && dto.approved_amount !== undefined) {
         const numAmount = Number(dto.approved_amount);
         const currentRuleLimit = application.credit_rule?.max_credit_limit
            ? Number(application.credit_rule.max_credit_limit)
            : Infinity;
         // Grandfather existing pending applications strictly based on rule_limit_at_submission in DB
         const submissionLimit = application.rule_limit_at_submission != null
            ? Number(application.rule_limit_at_submission)
            : null;
         const maxAllowedLimit = submissionLimit != null
            ? Math.max(submissionLimit, currentRuleLimit === Infinity ? 0 : currentRuleLimit)
            : currentRuleLimit;
         if (numAmount > maxAllowedLimit) {
            throw new BadRequestException({
               code: 'amount_exceeds_max_limit',
               message: `Approved amount cannot exceed maximum limit of RM ${maxAllowedLimit.toFixed(2)}.`,
            });
         }
      }

      const approverName = reviewer.full_name || 'Approver';
      const appId = application.credit_application_id;
      const applicantName = application.user.full_name;
      const applicantUserId = application.user_id;

      const nextActiveReview = application.stage_reviews
         .filter(
            (r) =>
               r.stage_order > currentReview.stage_order &&
               r.status !== 'SKIPPED'
         )
         .sort((a, b) => a.stage_order - b.stage_order)[0];

      const { appDetails: updatedApp, newlyActivatedReview } = await this.prisma.$transaction(async (tx) => {
         let newlyActivatedReview: {
            review_id: string;
            stage_order: number;
            stage_id?: string | null;
            assigned_approver_id: string | null;
            isUnassignedFallback: boolean;
            facultyDisplay?: string;
         } | null = null;
         const now = new Date();

         if (dto.decision === ReviewDecision.REJECTED) {
            // Reject current stage
            await tx.creditApplicationStageReview.update({
               where: { review_id: currentReview.review_id },
               data: {
                  status: 'REJECTED',
                  remarks: dto.remarks || 'Application rejected.',
                  decided_at: now,
                  assigned_approver_id: reviewerUserId,
               },
            });

            // Mark subsequent stages as SKIPPED
            const laterReviews = application.stage_reviews.filter(
               (r) => r.stage_order > currentReview.stage_order
            );
            for (const r of laterReviews) {
               await tx.creditApplicationStageReview.update({
                  where: { review_id: r.review_id },
                  data: { status: 'SKIPPED' },
               });
            }

            // Finalize application as REJECTED
            await tx.creditApplication.update({
               where: { credit_application_id: applicationId },
               data: {
                  status: 'REJECTED',
                  finalized_at: now,
               },
            });
         } else {
            // Decision is APPROVED
            await tx.creditApplicationStageReview.update({
               where: { review_id: currentReview.review_id },
               data: {
                  status: 'APPROVED',
                  remarks: dto.remarks || null,
                  decided_at: now,
                  assigned_approver_id: reviewerUserId,
               },
            });

            // Check if there is a next active stage
            if (nextActiveReview) {
               const isFinalStage =
                  nextActiveReview.stage_order === 3 ||
                  nextActiveReview.stage_order === application.stage_reviews.length;

               if (isFinalStage) {
                  // Stage 3 / Final Stage: handled centrally by RFaC (Super Admins)
                  await tx.creditApplicationStageReview.update({
                     where: { review_id: nextActiveReview.review_id },
                     data: { status: 'PENDING' },
                  });
                  newlyActivatedReview = {
                     review_id: nextActiveReview.review_id,
                     stage_order: nextActiveReview.stage_order,
                     stage_id: nextActiveReview.stage_id,
                     assigned_approver_id: nextActiveReview.assigned_approver_id || null,
                     isUnassignedFallback: false,
                  };
               } else {
                  // Intermediate stage: dynamically refresh assigned approver from latest configuration
                  const applicantUser = await tx.user.findUnique({
                     where: { user_id: application.user_id },
                     include: {
                        role: true,
                        internal_user: {
                           include: {
                              faculty: true,
                              department: { include: { faculty: true } },
                           },
                        },
                     },
                  });

                  const appFaculty =
                     applicantUser?.internal_user?.faculty?.faculty_name ||
                     applicantUser?.internal_user?.department?.faculty?.faculty_name ||
                     '';
                  const appDept =
                     applicantUser?.internal_user?.department?.department_name || '';

                  const facultyDisplay = appFaculty
                     ? appFaculty.trim().toLowerCase().startsWith('faculty')
                        ? appFaculty.trim()
                        : `Faculty of ${appFaculty.trim()}`
                     : 'the applicant faculty';

                  const stageApprovers = nextActiveReview.stage_id && appFaculty
                     ? await tx.approvalStageApprover.findMany({
                          where: {
                             stage_id: nextActiveReview.stage_id,
                             faculty_name: { equals: appFaculty, mode: 'insensitive' },
                          },
                       })
                     : [];

                  const deptApprover = appDept
                     ? stageApprovers.find(
                          (a) =>
                             a.department_name &&
                             a.department_name.toLowerCase() === appDept.trim().toLowerCase() &&
                             a.approver_user_id
                       )
                     : null;
                  const facultyApprover = stageApprovers.find(
                     (a) => !a.department_name && a.approver_user_id
                  );
                  const freshApprover = deptApprover || facultyApprover;

                  const isStudentWorkflow =
                     Boolean(applicantUser?.role.role_name.includes('STUDENT')) ||
                     Boolean(application.user.role.role_name.includes('STUDENT'));
                  const isStudentStage2 = isStudentWorkflow && nextActiveReview.stage_order === 2;

                  const stage1Review = application.stage_reviews.find((r) => r.stage_order === 1);
                  const supervisorUserId = stage1Review?.assigned_approver_id;

                  let resolvedApproverId: string | null = null;
                  let shouldAutoSkip = false;
                  let isUnassignedFallback = false;

                  if (freshApprover?.approver_user_id) {
                     // Configured approver found. Re-check collision if student Stage 2
                     if (isStudentStage2 && supervisorUserId && freshApprover.approver_user_id === supervisorUserId) {
                        const isUg =
                           applicantUser?.role.role_name === 'UG_STUDENT' ||
                           application.user.role.role_name === 'UG_STUDENT';
                        const preferredPosition = isUg ? 'DEPUTY_DEAN_UG' : 'DEPUTY_DEAN_PG';

                        let escalatedApprover = stageApprovers.find(
                           (a) =>
                              a.approver_position_code === preferredPosition &&
                              a.approver_user_id &&
                              a.approver_user_id !== supervisorUserId
                        );

                        if (!escalatedApprover) {
                           const foundInDb = await tx.approvalStageApprover.findFirst({
                              where: {
                                 faculty_name: { equals: appFaculty, mode: 'insensitive' },
                                 approver_position_code: preferredPosition,
                                 approver_user_id: { not: supervisorUserId },
                              },
                           });
                           if (foundInDb?.approver_user_id) {
                              escalatedApprover = foundInDb as any;
                           }
                        }

                        if (escalatedApprover?.approver_user_id) {
                           resolvedApproverId = escalatedApprover.approver_user_id;
                        } else {
                           resolvedApproverId = null;
                           isUnassignedFallback = true;
                        }
                     } else {
                        resolvedApproverId = freshApprover.approver_user_id;
                     }
                  } else {
                     // Approver deleted or unconfigured while in transit!
                     // For student Stage 2: fallback to Deputy Dean UG/PG if configured
                     if (isStudentStage2) {
                        const isUg =
                           applicantUser?.role.role_name === 'UG_STUDENT' ||
                           application.user.role.role_name === 'UG_STUDENT';
                        const preferredPosition = isUg ? 'DEPUTY_DEAN_UG' : 'DEPUTY_DEAN_PG';

                        const fallbackDeputyDean = await tx.approvalStageApprover.findFirst({
                           where: {
                              faculty_name: { equals: appFaculty, mode: 'insensitive' },
                              approver_position_code: preferredPosition,
                              approver_user_id: { not: supervisorUserId || undefined },
                           },
                        });

                        if (fallbackDeputyDean?.approver_user_id) {
                           resolvedApproverId = fallbackDeputyDean.approver_user_id;
                        } else {
                           // No Deputy Dean -> fallback to Super Admin (RFaC)
                           resolvedApproverId = null;
                           isUnassignedFallback = true;
                        }
                     } else {
                        // Any intermediate stage without approver -> fallback to Super Admin (RFaC)
                        resolvedApproverId = null;
                        isUnassignedFallback = true;
                     }
                  }

                  if (shouldAutoSkip) {
                     // Auto-skip Stage 2
                     await tx.creditApplicationStageReview.update({
                        where: { review_id: nextActiveReview.review_id },
                        data: {
                           status: 'SKIPPED',
                           remarks: 'Skipped: Same approver as Stage 1',
                           decided_at: now,
                           assigned_approver_id: null,
                        },
                     });

                     // Advance directly to subsequent stage (e.g. Stage 3 RFaC)
                     const subsequentStage = application.stage_reviews
                        .filter(
                           (r) =>
                              r.stage_order > nextActiveReview.stage_order &&
                              r.status !== 'SKIPPED'
                        )
                        .sort((a, b) => a.stage_order - b.stage_order)[0];

                     if (subsequentStage) {
                        await tx.creditApplicationStageReview.update({
                           where: { review_id: subsequentStage.review_id },
                           data: { status: 'PENDING' },
                        });
                        newlyActivatedReview = {
                           review_id: subsequentStage.review_id,
                           stage_order: subsequentStage.stage_order,
                           stage_id: subsequentStage.stage_id,
                           assigned_approver_id: subsequentStage.assigned_approver_id || null,
                           isUnassignedFallback: false,
                        };
                     }
                  } else {
                     await tx.creditApplicationStageReview.update({
                        where: { review_id: nextActiveReview.review_id },
                        data: {
                           status: 'PENDING',
                           assigned_approver_id: resolvedApproverId,
                        },
                     });
                     newlyActivatedReview = {
                        review_id: nextActiveReview.review_id,
                        stage_order: nextActiveReview.stage_order,
                        stage_id: nextActiveReview.stage_id,
                        assigned_approver_id: resolvedApproverId,
                        isUnassignedFallback,
                        facultyDisplay,
                     };
                  }
               }
            } else {
               // Final stage approved (RFaC) -> Finalize Application & Top up user credit balance
               const finalAmount = dto.approved_amount !== undefined
                  ? new Prisma.Decimal(dto.approved_amount)
                  : application.approved_amount || application.requested_amount;

               await tx.creditApplication.update({
                  where: { credit_application_id: applicationId },
                  data: {
                     status: 'APPROVED',
                     approved_amount: finalAmount,
                     finalized_at: now,
                  },
               });

               // Update / Create user credit balance
               const existingBalance = await tx.creditBalance.findUnique({
                  where: { user_id: application.user_id },
               });

               let isOldExpired = false;
               if (existingBalance?.valid_until) {
                  const endOfDay = new Date(existingBalance.valid_until);
                  endOfDay.setHours(23, 59, 59, 999);
                  isOldExpired = new Date().getTime() > endOfDay.getTime();
               }

               if (isOldExpired && existingBalance && Number(existingBalance.balance) > 0) {
                  await tx.creditTransaction.create({
                     data: {
                        user_id: application.user_id,
                        transaction_type: 'EXPIRED',
                        amount: new Prisma.Decimal(Number(existingBalance.balance)),
                        balance_before: new Prisma.Decimal(Number(existingBalance.balance)),
                        balance_after: new Prisma.Decimal(0),
                        description: `Credit balance expired on ${new Date(existingBalance.valid_until!).toISOString().split('T')[0]}`,
                     },
                  });
               }

               const oldBalance = existingBalance && !isOldExpired ? Number(existingBalance.balance) : 0.0;
               const newBalance = oldBalance + Number(finalAmount);
               const newTotalApproved = isOldExpired ? Number(finalAmount) : (Number(existingBalance?.total_approved ?? 0) + Number(finalAmount));
               const newTotalUsed = isOldExpired ? new Prisma.Decimal(0.0) : (existingBalance?.total_used ?? new Prisma.Decimal(0.0));

               if (existingBalance) {
                  await tx.creditBalance.update({
                     where: { user_id: application.user_id },
                     data: {
                        balance: new Prisma.Decimal(newBalance),
                        total_approved: new Prisma.Decimal(newTotalApproved),
                        total_used: newTotalUsed,
                        valid_from: application.academic_period?.start_date ?? existingBalance.valid_from,
                        valid_until: application.academic_period?.end_date ?? existingBalance.valid_until,
                     },
                  });
               } else {
                  await tx.creditBalance.create({
                     data: {
                        user_id: application.user_id,
                        balance: finalAmount,
                        total_approved: finalAmount,
                        total_used: new Prisma.Decimal(0.0),
                        valid_from: application.academic_period?.start_date,
                        valid_until: application.academic_period?.end_date,
                     },
                  });
               }

               // Log credit transaction
               await tx.creditTransaction.create({
                  data: {
                     user_id: application.user_id,
                     transaction_type: 'TOP_UP',
                     amount: finalAmount,
                     balance_before: new Prisma.Decimal(oldBalance),
                     balance_after: new Prisma.Decimal(newBalance),
                     credit_application_id: application.credit_application_id,
                     description: 'Approved credit application',
                  },
               });
            }
         }

         return {
            appDetails: await this.getApplicationDetails(applicationId, tx),
            newlyActivatedReview,
         };
      });

      // Dispatch notifications asynchronously
      try {
         const rawId = appId || '';
         const shortAppId = rawId.length > 8 ? `${rawId.substring(0, 8)}…` : rawId;
         if (dto.decision === ReviewDecision.REJECTED) {
            // ❌ Rejected
            await this.notificationService.createCreditNotification(
               applicantUserId,
               {
                  text: `Your credit application (ID: ${shortAppId}) was rejected at Stage ${currentReview.stage_order} by ${approverName}.`,
                  code: 'credit_rejected',
                  params: {
                     appId: shortAppId,
                     stage: currentReview.stage_order,
                     approver: approverName,
                  },
               },
               `LIMS Notification: Credit Application Rejected`,
               `Your credit application (ID: ${shortAppId}) has been rejected at Stage ${currentReview.stage_order} by ${approverName}.`
            );
         } else {
            // ✅ Approved
            if (newlyActivatedReview) {
               const activeOrder = newlyActivatedReview.stage_order;

               // Intermediate Stage Approved - Notify applicant of stage advancement
               await this.notificationService.createCreditNotification(
                  applicantUserId,
                  {
                     text: `Your credit application (ID: ${shortAppId}) has been approved at Stage ${currentReview.stage_order} by ${approverName} and advanced to Stage ${activeOrder}.`,
                     code: 'credit_stage_approved',
                     params: {
                        appId: shortAppId,
                        stage: currentReview.stage_order,
                        approver: approverName,
                        nextStage: activeOrder,
                     },
                  },
                  `LIMS Notification: Credit Application Approved for Next Review Stage`,
                  `Your credit application (ID: ${shortAppId}) has been approved at Stage ${currentReview.stage_order} by ${approverName} and has been forwarded to Stage ${activeOrder} for further review.`
               );

               // Notify Next Active Stage Approver(s)
               if (newlyActivatedReview.assigned_approver_id) {
                  await this.notificationService.createCreditNotification(
                     newlyActivatedReview.assigned_approver_id,
                     {
                        text: `Credit application (ID: ${shortAppId}) by ${applicantName} is now awaiting your review at Stage ${activeOrder}.`,
                        code: 'credit_awaiting_review',
                        params: { appId: shortAppId, applicant: applicantName, stage: activeOrder },
                     },
                     `LIMS Notification: Credit Application Awaiting Your Review`,
                     `A credit application (ID: ${shortAppId}) submitted by ${applicantName} is now awaiting your review at Stage ${activeOrder}.`
                  );
               } else if (newlyActivatedReview.stage_order === 3) {
                  // Central Stage 3 (RFaC)
                  const superAdmins = await this.prisma.user.findMany({
                     where: {
                        role: { role_name: 'SUPER_ADMIN' },
                        is_active: true,
                     },
                     select: { user_id: true },
                  });

                  for (const sa of superAdmins) {
                     await this.notificationService.createCreditNotification(
                        sa.user_id,
                        {
                           text: `Credit application (ID: ${shortAppId}) by ${applicantName} is now awaiting your final review at Stage 3.`,
                           code: 'credit_awaiting_final_review',
                           params: { appId: shortAppId, applicant: applicantName },
                        },
                        `LIMS Notification: Credit Application Awaiting Your Review`,
                        `A credit application (ID: ${shortAppId}) submitted by ${applicantName} is now awaiting your final review at Stage 3.`
                     );
                  }
               } else {
                  // Intermediate stage (Stage 1 or 2) missing approver -> notify Super Admins with Missing Credit Approver Configuration
                  const superAdmins = await this.prisma.user.findMany({
                     where: {
                        role: { role_name: 'SUPER_ADMIN' },
                        is_active: true,
                     },
                     select: { user_id: true },
                  });

                  const userRole = application.user.role.role_name || '';
                  const isUg = userRole === 'UG_STUDENT';
                  const isPg = userRole.includes('PG') || userRole === 'PG_STUDENT';
                  const isStudent = userRole.includes('STUDENT');
                  const workflowLabel = isUg
                     ? 'Undergraduate Student'
                     : isPg
                     ? 'Postgraduate Student'
                     : isStudent
                     ? 'Student'
                     : 'Staff';
                  const workflowKey = isUg
                     ? 'student_ug'
                     : isPg
                       ? 'student_pg'
                       : isStudent
                         ? 'student'
                         : 'staff';
                  const facultyDisplay = newlyActivatedReview.facultyDisplay || 'The faculty';

                  const inAppMessage = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow to proceed with pending credit applications.`;
                  const emailSubject = 'LIMS Notification: Missing Credit Approver Configuration';
                  const emailContent = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow to proceed with pending credit applications. Please review and complete the approver configuration for the affected stage(s).`;
                  const footerText = 'You can log in to the LIMS portal to view more details and manage approval configuration.';

                  for (const sa of superAdmins) {
                     await this.notificationService.createCreditNotification(
                        sa.user_id,
                        {
                           text: inAppMessage,
                           code: 'credit_missing_approver_pending',
                           params: { faculty: facultyDisplay, workflow: workflowKey },
                        },
                        emailSubject,
                        emailContent,
                        footerText
                     );
                  }
               }
            } else {
               // 🎉 Final Stage Approved (Fully Approved)
               const finalAmount = dto.approved_amount !== undefined
                  ? dto.approved_amount
                  : Number(application.approved_amount || application.requested_amount);

               await this.notificationService.createCreditNotification(
                  applicantUserId,
                  {
                     text: `Congratulations! Your credit application (ID: ${shortAppId}) has been fully approved for RM ${Number(finalAmount).toFixed(2)}. Your account balance has been topped up.`,
                     code: 'credit_fully_approved',
                     params: { appId: shortAppId, amount: Number(finalAmount).toFixed(2) },
                  },
                  `LIMS Notification: Credit Application Fully Approved`,
                  `Congratulations! Your credit application (ID: ${shortAppId}) has been fully approved. An amount of RM ${Number(finalAmount).toFixed(2)} has been credited to your account balance.`
               );
            }
         }
      } catch (notifErr) {
         console.error('Failed to send stage review notification:', notifErr);
      }

      return updatedApp;
   }

   private async getApplicationDetails(applicationId: string, tx: Prisma.TransactionClient) {
      const app = await tx.creditApplication.findUnique({
         where: { credit_application_id: applicationId },
         include: {
            academic_period: true,
            credit_rule: true,
            user: {
               select: {
                  user_id: true,
                  full_name: true,
                  email: true,
                  contact_number: true,
                  role: { select: { role_name: true } },
                  internal_user: {
                     select: {
                        matric_or_staff_id: true,
                        position: true,
                        faculty: { select: { faculty_name: true } },
                        department: { select: { department_name: true } },
                     },
                  },
               },
            },
            stage_reviews: {
               orderBy: { stage_order: 'asc' },
               include: {
                  assigned_approver: {
                     select: {
                        user_id: true,
                        full_name: true,
                        email: true,
                        stage_approvers: { select: { stage_id: true, approver_position_code: true } },
                     },
                  },
               },
            },
         },
      });

      return this.formatApplicationResponse(app);
   }

   private formatApplicationResponse(app: any) {
      if (!app) return null;
      return {
         id: app.credit_application_id,
         credit_application_id: app.credit_application_id,
         dateTime: app.submitted_at,
         submitted_at: app.submitted_at,
         finalized_at: app.finalized_at,
         projectTitle: app.project_title,
         requestedAmount: Number(app.requested_amount),
         approvedAmount: app.approved_amount ? Number(app.approved_amount) : null,
         ruleLimitAtSubmission: app.rule_limit_at_submission ? Number(app.rule_limit_at_submission) : null,
         rule_limit_at_submission: app.rule_limit_at_submission ? Number(app.rule_limit_at_submission) : null,
         justification: app.justification,
         supervisorName: app.supervisor_name,
         supervisorEmail: app.supervisor_email,
         supervisor: app.supervisor_name,
         status: app.status,
         user: app.user,
         academic_period_id: app.academic_period_id,
         academic_period: app.academic_period,
         credit_rule: app.credit_rule,
         stageReviews: (app.stage_reviews || []).map((r: any) => {
            const { stage_approvers, ...assignedApprover } = r.assigned_approver ?? {};
            return {
               review_id: r.review_id,
               stage_order: r.stage_order,
               status: r.status,
               remarks: r.remarks,
               decided_at: r.decided_at,
               decidedAt: r.decided_at,
               assigned_approver: r.assigned_approver ? assignedApprover : null,
               approver_name:
                  r.stage_order === 3
                     ? 'Research Facility Centre (RFaC)'
                     : r.assigned_approver?.full_name || null,
               approver_position_code: this.stageApproverPositionCode(r.stage_id, stage_approvers),
            };
         }),
      };
   }

   /**
    * The position (e.g. DEPUTY_DEAN_UG) the assigned approver is configured with: for this stage first,
    * else any stage, since an escalated approver (Deputy Dean) can come from another stage's configuration.
    */
   private stageApproverPositionCode(
      stageId: string | null,
      stageApprovers?: { stage_id: string; approver_position_code: string }[]
   ): string | null {
      if (!stageApprovers?.length) return null;
      const forThisStage = stageApprovers.find((a) => a.stage_id === stageId);
      return (forThisStage ?? stageApprovers[0]).approver_position_code;
   }

   async getMyTransactions(userId: string) {
      const transactions = await this.prisma.creditTransaction.findMany({
         where: { user_id: userId },
         orderBy: { created_at: 'desc' },
         include: {
            booking: {
               include: {
                  equipment: {
                     select: { equipment_name: true },
                  },
               },
            },
            credit_application: {
               select: {
                  credit_application_id: true,
                  project_title: true,
               },
            },
         },
      });

      return transactions.map((tx) => {
         let description = tx.description;
         if (tx.transaction_type === 'TOP_UP') {
            description = 'Approved credit application';
         } else if (tx.transaction_type === 'DEDUCTION') {
            const eqName = tx.booking?.equipment.equipment_name;
            if (eqName) {
               description = `Booking - ${eqName}`;
            } else if (description) {
               description = description.replace(/^Booking(\s*#[a-f0-9-]+)?\s*-\s*/i, 'Booking - ');
            }
         } else if (tx.transaction_type === 'EXPIRED') {
            description = tx.description || 'Credit balance expired';
         }

         return {
            transaction_id: tx.transaction_id,
            id: tx.transaction_id,
            dateTime: tx.created_at,
            type: tx.transaction_type,
            amount: Number(tx.amount),
            balance_before: Number(tx.balance_before),
            balance_after: Number(tx.balance_after),
            balance: Number(tx.balance_after),
            description,
            details: description,
            credit_application_id: tx.credit_application_id,
            applicationId: tx.credit_application_id,
            booking_id: tx.booking_id,
            bookingId: tx.booking_id,
            equipmentName: tx.booking?.equipment.equipment_name,
         };
      });
   }
}
