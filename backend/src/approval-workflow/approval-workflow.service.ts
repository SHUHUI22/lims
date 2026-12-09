import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { SetStageApproverDto } from './dto/set-stage-approver.dto';

@Injectable()
export class ApprovalWorkflowService {
   constructor(
      private readonly prisma: PrismaService,
      private readonly notificationService: NotificationService,
   ) {}

   async getWorkflows() {
      const workflows = await this.prisma.approvalWorkflow.findMany({
         where: {
            applicant_roles: {
               some: {},
            },
         },
         include: {
            applicant_roles: {
               include: {
                  applicant_role: {
                     select: {
                        role_id: true,
                        role_name: true,
                     },
                  },
               },
            },
            stages: {
               orderBy: { stage_order: 'asc' },
               include: {
                  approvers: {
                     include: {
                        approver_user: {
                           select: {
                              user_id: true,
                              full_name: true,
                              email: true,
                              contact_number: true,
                              is_active: true,
                              role: {
                                 select: {
                                    role_id: true,
                                    role_name: true,
                                 },
                              },
                           },
                        },
                     },
                  },
               },
            },
         },
         orderBy: { workflow_code: 'asc' },
      });

      return workflows.map((wf) => ({
         workflow_id: wf.workflow_id,
         workflow_code: wf.workflow_code,
         applicant_roles: wf.applicant_roles.map((ar) => ({
            applicant_role_id: ar.applicant_role_id,
            role_name: ar.applicant_role.role_name,
         })),
         stages: wf.stages.map((st) => ({
            stage_id: st.stage_id,
            workflow_id: st.workflow_id,
            stage_order: st.stage_order,
            approvers: st.approvers.map((ap) => ({
               stage_approver_id: ap.stage_approver_id,
               stage_id: ap.stage_id,
               faculty_name: ap.faculty_name,
               department_name: ap.department_name,
               approver_position_code: ap.approver_position_code,
               approver_user: ap.approver_user,
            })),
         })),
      }));
   }

   async getWorkflowById(workflowId: string) {
      const wf = await this.prisma.approvalWorkflow.findFirst({
         where: {
            OR: [{ workflow_id: workflowId }, { workflow_code: workflowId }],
         },
         include: {
            applicant_roles: {
               include: {
                  applicant_role: {
                     select: {
                        role_id: true,
                        role_name: true,
                     },
                  },
               },
            },
            stages: {
               orderBy: { stage_order: 'asc' },
               include: {
                  approvers: {
                     include: {
                        approver_user: {
                           select: {
                              user_id: true,
                              full_name: true,
                              email: true,
                              contact_number: true,
                              is_active: true,
                              role: {
                                 select: {
                                    role_id: true,
                                    role_name: true,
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

      if (!wf) {
         throw new NotFoundException({
            code: 'workflow_not_found',
            message: `Approval workflow '${workflowId}' not found.`,
         });
      }

      return {
         workflow_id: wf.workflow_id,
         workflow_code: wf.workflow_code,
         applicant_roles: wf.applicant_roles.map((ar) => ({
            applicant_role_id: ar.applicant_role_id,
            role_name: ar.applicant_role.role_name,
         })),
         stages: wf.stages.map((st) => ({
            stage_id: st.stage_id,
            workflow_id: st.workflow_id,
            stage_order: st.stage_order,
            approvers: st.approvers.map((ap) => ({
               stage_approver_id: ap.stage_approver_id,
               stage_id: ap.stage_id,
               faculty_name: ap.faculty_name,
               department_name: ap.department_name,
               approver_position_code: ap.approver_position_code,
               approver_user: ap.approver_user,
            })),
         })),
      };
   }

   async setStageApprover(stageId: string, dto: SetStageApproverDto) {
      const stage = await this.prisma.approvalStage.findUnique({
         where: { stage_id: stageId },
         include: { workflow: true },
      });

      if (!stage) {
         throw new NotFoundException({
            code: 'stage_not_found',
            message: `Approval stage '${stageId}' not found.`,
         });
      }

      const normalizedEmail = dto.email.trim().toLowerCase();
      let user = await this.prisma.user.findUnique({
         where: { email: normalizedEmail },
         include: { role: true },
      });

      if (!user) {
         let ptjAdminRole = await this.prisma.role.findUnique({
            where: { role_name: 'PTJ_ADMIN' },
         });

         if (!ptjAdminRole) {
            ptjAdminRole = await this.prisma.role.create({
               data: { role_name: 'PTJ_ADMIN' },
            });
         }

         user = await this.prisma.user.create({
            data: {
               email: normalizedEmail,
               full_name: dto.full_name.trim(),
               role_id: ptjAdminRole.role_id,
               is_active: true,
            },
            include: { role: true },
         });
      }

      const normalizedFaculty = dto.faculty_name.trim();
      const normalizedDepartment = dto.department_name?.trim() ? dto.department_name.trim() : null;
      const normalizedPosition = dto.approver_position_code.trim().toUpperCase();

      // 1. Position vs Workflow Mismatch
      if (stage.workflow?.workflow_code === 'STUDENT_UG' && normalizedPosition === 'DEPUTY_DEAN_PG') {
         throw new BadRequestException({
            code: 'position_workflow_mismatch',
            message: 'Deputy Dean (Postgraduate) cannot be assigned to the Undergraduate Student workflow.',
         });
      }

      if (stage.workflow?.workflow_code === 'STUDENT_PG' && normalizedPosition === 'DEPUTY_DEAN_UG') {
         throw new BadRequestException({
            code: 'position_workflow_mismatch',
            message: 'Deputy Dean (Undergraduate) cannot be assigned to the Postgraduate Student workflow.',
         });
      }

      // 2. Same Person in Multiple Stages of the same workflow
      const samePersonOtherStage = await this.prisma.approvalStageApprover.findFirst({
         where: {
            stage_id: { not: stageId },
            stage: { workflow_id: stage.workflow?.workflow_id || stage.workflow_id },
            approver_user_id: user.user_id,
            faculty_name: { equals: normalizedFaculty, mode: 'insensitive' },
            OR: [
               { department_name: null },
               { department_name: '' },
               ...(normalizedDepartment ? [{ department_name: normalizedDepartment }] : []),
            ],
         },
      });

      if (samePersonOtherStage) {
         throw new BadRequestException({
            code: 'same_person_multiple_stages',
            message: `${dto.full_name} is already assigned to another stage for this faculty/department. The same person cannot be assigned to both stages.`,
         });
      }

      const existingApprover = await this.prisma.approvalStageApprover.findFirst({
         where: {
            stage_id: stageId,
            faculty_name: normalizedFaculty,
            department_name: normalizedDepartment,
         },
      });

      // 3. Identical Assignment (saving an edit without changing the person is not a conflict)
      if (existingApprover && existingApprover.approver_user_id === user.user_id && !dto.is_edit) {
         throw new BadRequestException({
            code: 'identical_assignment',
            message: `${dto.full_name} is already assigned as the approver for this stage for this faculty/department.`,
         });
      }

      // 4. Slot already occupied by another approver (only an edit may replace it)
      if (existingApprover && !dto.is_edit) {
         throw new BadRequestException({
            code: 'slot_already_occupied',
            message: `An approver is already assigned to this stage for this faculty/department. Please edit the existing entry instead.`,
         });
      }

      let approverRecord;
      if (existingApprover) {
         approverRecord = await this.prisma.approvalStageApprover.update({
            where: { stage_approver_id: existingApprover.stage_approver_id },
            data: {
               faculty_name: normalizedFaculty,
               department_name: normalizedDepartment,
               approver_position_code: normalizedPosition,
               approver_user_id: user.user_id,
            },
            include: {
               approver_user: {
                  select: {
                     user_id: true,
                     full_name: true,
                     email: true,
                     contact_number: true,
                     is_active: true,
                     role: { select: { role_id: true, role_name: true } },
                  },
               },
            },
         });
      } else {
         approverRecord = await this.prisma.approvalStageApprover.create({
            data: {
               stage_id: stageId,
               faculty_name: normalizedFaculty,
               department_name: normalizedDepartment,
               approver_position_code: normalizedPosition,
               approver_user_id: user.user_id,
            },
            include: {
               approver_user: {
                  select: {
                     user_id: true,
                     full_name: true,
                     email: true,
                     contact_number: true,
                     is_active: true,
                     role: { select: { role_id: true, role_name: true } },
                  },
               },
            },
         });
      }

      // 4. Link and notify any in-flight applications waiting for this stage and faculty that are currently unassigned
      try {
         const unassignedReviews = await this.prisma.creditApplicationStageReview.findMany({
            where: {
               stage_order: stage.stage_order,
               status: { in: ['PENDING', 'WAITING'] },
               assigned_approver_id: null,
               credit_application: {
                  status: 'PENDING',
                  user: {
                     internal_user: {
                        OR: [
                           { faculty: { faculty_name: { equals: normalizedFaculty, mode: 'insensitive' } } },
                           { department: { faculty: { faculty_name: { equals: normalizedFaculty, mode: 'insensitive' } } } },
                        ],
                        ...(normalizedDepartment
                           ? { department: { department_name: { equals: normalizedDepartment, mode: 'insensitive' } } }
                           : {}),
                     },
                  },
               },
            },
            include: {
               credit_application: {
                  include: {
                     user: { select: { full_name: true, role: { select: { role_name: true } } } },
                     stage_reviews: true,
                  },
               },
            },
         });

         for (const pr of unassignedReviews) {
            // Anti-collision check: do not assign Stage 2 to same person who is Stage 1 supervisor
            if (stage.stage_order === 2) {
               const stage1 = pr.credit_application.stage_reviews.find((r) => r.stage_order === 1);
               if (stage1?.assigned_approver_id === user.user_id) {
                  continue;
               }
            }

            await this.prisma.creditApplicationStageReview.update({
               where: { review_id: pr.review_id },
               data: {
                  assigned_approver_id: user.user_id,
                  stage_id: pr.stage_id || stageId,
               },
            });

            if (pr.status === 'PENDING') {
               const rawId = pr.credit_application.credit_application_id || '';
               const shortAppId = rawId.length > 8 ? `${rawId.substring(0, 8)}…` : rawId;
               const applicantName = pr.credit_application.user?.full_name || 'Applicant';

               await this.notificationService
                  .createCreditNotification(
                     user.user_id,
                     {
                        text: `Credit application (ID: ${shortAppId}) by ${applicantName} is now awaiting your review at Stage ${stage.stage_order}.`,
                        code: 'credit_awaiting_review',
                        params: {
                           appId: shortAppId,
                           applicant: applicantName,
                           stage: stage.stage_order,
                        },
                     },
                     `LIMS Notification: Credit Application Awaiting Your Review`,
                     `A credit application (ID: ${shortAppId}) submitted by ${applicantName} has been assigned to you and is now awaiting your review at Stage ${stage.stage_order}.`,
                     `You can log in to the LIMS portal to review and take action on this application.`
                  )
                  .catch((err) => console.error('Failed to notify newly assigned approver:', err));
            }
         }
      } catch (linkErr) {
         console.error('Failed to link in-flight applications to newly assigned approver:', linkErr);
      }

      return {
         stage_approver_id: approverRecord.stage_approver_id,
         stage_id: approverRecord.stage_id,
         faculty_name: approverRecord.faculty_name,
         department_name: approverRecord.department_name,
         approver_position_code: approverRecord.approver_position_code,
         approver_user: approverRecord.approver_user,
      };
   }

   async deleteStageApprover(stageId: string, facultyName?: string, stageApproverId?: string) {
      const stage = await this.prisma.approvalStage.findUnique({
         where: { stage_id: stageId },
         include: { workflow: true },
      });

      if (!stage) {
         throw new NotFoundException({
            code: 'stage_not_found',
            message: `Approval stage '${stageId}' not found.`,
         });
      }

      const approversToDelete = await this.prisma.approvalStageApprover.findMany({
         where: {
            stage_id: stageId,
            ...(stageApproverId ? { stage_approver_id: stageApproverId } : {}),
            ...(facultyName ? { faculty_name: facultyName.trim() } : {}),
         },
      });

      const deletedUserIds = approversToDelete.map((a) => a.approver_user_id).filter(Boolean) as string[];

      const result = await this.prisma.approvalStageApprover.deleteMany({
         where: {
            stage_id: stageId,
            ...(stageApproverId ? { stage_approver_id: stageApproverId } : {}),
            ...(facultyName ? { faculty_name: facultyName.trim() } : {}),
         },
      });

      // If any in-flight reviews were assigned to the deleted approver, flag them as unassigned and notify Super Admins
      if (deletedUserIds.length > 0) {
         try {
            const affectedReviews = await this.prisma.creditApplicationStageReview.findMany({
               where: {
                  stage_order: stage.stage_order,
                  status: { in: ['PENDING', 'WAITING'] },
                  assigned_approver_id: { in: deletedUserIds },
                  credit_application: { status: 'PENDING' },
               },
               include: {
                  credit_application: {
                     include: {
                        user: {
                           select: {
                              full_name: true,
                              role: { select: { role_name: true } },
                              internal_user: {
                                 select: {
                                    faculty: { select: { faculty_name: true } },
                                    department: { select: { faculty: { select: { faculty_name: true } } } },
                                 },
                              },
                           },
                        },
                     },
                  },
               },
            });

            for (const review of affectedReviews) {
               await this.prisma.creditApplicationStageReview.update({
                  where: { review_id: review.review_id },
                  data: { assigned_approver_id: null },
               });

               // Only alert Super Admins immediately if the review is currently PENDING (active & stranded)
               // Downstream WAITING stages will notify Super Admins if/when the application advances to them
               if (review.status === 'PENDING') {
                  const rawId = review.credit_application.credit_application_id || '';
                  const shortAppId = rawId.length > 8 ? `${rawId.substring(0, 8)}…` : rawId;
                  const userRoleName = review.credit_application.user?.role?.role_name || '';

                  const isUg = userRoleName === 'UG_STUDENT';
                  const isPg = userRoleName.includes('PG') || userRoleName === 'PG_STUDENT';
                  const isStudent = userRoleName.includes('STUDENT');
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

                  const facultyNameFound =
                     review.credit_application.user?.internal_user?.faculty?.faculty_name ||
                     review.credit_application.user?.internal_user?.department?.faculty?.faculty_name ||
                     facultyName ||
                     'The faculty';

                  const facultyDisplay = facultyNameFound.trim().toLowerCase().startsWith('faculty')
                     ? facultyNameFound.trim()
                     : `Faculty of ${facultyNameFound.trim()}`;

                  const inAppMessage = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow to proceed with pending credit applications.`;
                  const emailSubject = 'LIMS Notification: Missing Credit Approver Configuration';
                  const emailContent = `${facultyDisplay} is missing a required approver for the ${workflowLabel} workflow to proceed with pending credit applications. Please review and complete the approver configuration for the affected stage(s).`;
                  const footerText = 'You can log in to the LIMS portal to view more details and manage approval configuration.';

                  const superAdmins = await this.prisma.user.findMany({
                     where: { role: { role_name: 'SUPER_ADMIN' }, is_active: true },
                     select: { user_id: true },
                  });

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
            }
         } catch (unassignErr) {
            console.error('Failed to unassign deleted approvers from in-flight reviews:', unassignErr);
         }
      }

      return {
         success: true,
         deleted_count: result.count,
      };
   }
}
