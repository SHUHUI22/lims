import { Test, TestingModule } from '@nestjs/testing';
import { CreditApplicationService } from './credit-application.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { MockUmService } from '../mock-um/mock-um.service';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

describe('CreditApplicationService - Expiration Unit Tests', () => {
   let service: CreditApplicationService;

   const mockPrisma: any = {
      user: {
         findUnique: jest.fn(),
         findFirst: jest.fn().mockResolvedValue({ user_id: 'sup-1' }),
         findMany: jest.fn().mockResolvedValue([]),
         create: jest.fn(),
      },
      role: {
         findUnique: jest.fn().mockResolvedValue({ role_id: 'role-staff' }),
         create: jest.fn(),
      },
      faculty: {
         findFirst: jest.fn().mockResolvedValue({ faculty_id: 'fac-1' }),
      },
      internalUser: {
         create: jest.fn().mockResolvedValue({}),
      },
      creditRule: { findFirst: jest.fn() },
      creditApplication: {
         findMany: jest.fn(),
         findUnique: jest.fn(),
         findFirst: jest.fn(),
         create: jest.fn().mockResolvedValue({ credit_application_id: 'app-new-1' }),
         update: jest.fn(),
         count: jest.fn().mockResolvedValue(0),
      },
      creditApplicationStageReview: {
         create: jest.fn().mockResolvedValue({}),
         createMany: jest.fn(),
         findFirst: jest.fn().mockResolvedValue(null),
         update: jest.fn().mockResolvedValue({}),
      },
      academicPeriod: { findFirst: jest.fn() },
      creditBalance: {
         findUnique: jest.fn(),
         update: jest.fn(),
         create: jest.fn(),
      },
      booking: { findMany: jest.fn() },
      approvalWorkflowApplicantRole: { findFirst: jest.fn() },
      approvalStageApprover: {
         findFirst: jest.fn().mockResolvedValue(null),
         findMany: jest.fn().mockResolvedValue([]),
      },
      creditTransaction: { create: jest.fn() },
      $transaction: jest.fn(),
   };

   const mockNotification = {
      dispatchNotification: jest.fn(),
      createNotification: jest.fn(),
      createCreditNotification: jest.fn().mockResolvedValue({}),
   };

   const mockUm = {
      findStaffByEmail: jest.fn(),
      getStaffList: jest.fn().mockReturnValue([]),
   };

   beforeEach(async () => {
      jest.clearAllMocks();
      const module: TestingModule = await Test.createTestingModule({
         providers: [
            CreditApplicationService,
            { provide: PrismaService, useValue: mockPrisma },
            { provide: NotificationService, useValue: mockNotification },
            { provide: MockUmService, useValue: mockUm },
         ],
      }).compile();

      service = module.get<CreditApplicationService>(CreditApplicationService);
   });

   it('should ALLOW new application when previous credit balance has expired (does not throw has_remaining_balance)', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 20);

      mockPrisma.user.findUnique.mockResolvedValue({
         user_id: 'user-1',
         role: { role_name: 'UG_STUDENT' },
         role_id: 'role-ug',
         internal_user: { department: { faculty: { faculty_name: 'Engineering' } } },
      });

      mockPrisma.creditRule.findFirst.mockResolvedValue({
         config_id: 'rule-1',
         max_application: 3,
         max_credit_limit: new Prisma.Decimal(100),
         validity_type: 'SEMESTER',
      });

      mockPrisma.academicPeriod.findFirst.mockResolvedValue({
         period_id: 'period-2',
         end_date: new Date(Date.now() + 8640000000),
      });

      mockPrisma.creditApplication.findMany.mockImplementation((args: any) => {
         if (args?.where?.status === 'APPROVED') {
            return [{ approved_amount: new Prisma.Decimal(50) }];
         }
         return [];
      });

      // User has RM 50 leftover, but valid_until was 20 days ago (expired!)
      mockPrisma.creditBalance.findUnique.mockResolvedValue({
         user_id: 'user-1',
         balance: new Prisma.Decimal(50),
         total_approved: new Prisma.Decimal(50),
         valid_until: pastDate,
      });

      mockPrisma.booking.findMany.mockResolvedValue([]);

      mockPrisma.approvalWorkflowApplicantRole.findFirst.mockResolvedValue({
         workflow: {
            workflow_code: 'STUDENT_WORKFLOW',
            stages: [
               { stage_order: 1, approver_type: 'SUPERVISOR', stage_id: 's1', approvers: [] },
            ],
         },
      });

      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
         return callback(mockPrisma);
      });

      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-new-1',
         project_title: 'New FYP Project',
         user: { internal_user: { faculty: {} } },
         stage_reviews: [],
      });

      // Should succeed and NOT throw BadRequestException ('has_remaining_balance')
      const result = await service.apply('user-1', {
         project_title: 'New FYP Project',
         requested_amount: 50,
         justification: 'Need credit for test',
         supervisor_name: 'Dr. Test',
         supervisor_email: 'dr.test@um.edu.my',
      });

      expect(result).toBeDefined();
   });

   it('should REJECT new application when previous credit balance is NOT expired and has remaining balance', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 45); // 45 days in future

      mockPrisma.user.findUnique.mockResolvedValue({
         user_id: 'user-2',
         role: { role_name: 'UG_STUDENT' },
         role_id: 'role-ug',
         internal_user: { department: { faculty: { faculty_name: 'Engineering' } } },
      });

      mockPrisma.creditRule.findFirst.mockResolvedValue({
         config_id: 'rule-1',
         max_application: 3,
         max_credit_limit: new Prisma.Decimal(100),
         validity_type: 'SEMESTER',
      });

      mockPrisma.academicPeriod.findFirst.mockResolvedValue({
         period_id: 'period-1',
      });

      mockPrisma.creditApplication.findMany.mockImplementation((args: any) => {
         if (args?.where?.status === 'APPROVED') {
            return [{ approved_amount: new Prisma.Decimal(50) }];
         }
         return [];
      });

      // User has RM 50 leftover, and valid_until is still active!
      mockPrisma.creditBalance.findUnique.mockResolvedValue({
         user_id: 'user-2',
         balance: new Prisma.Decimal(50),
         total_approved: new Prisma.Decimal(50),
         valid_until: futureDate,
      });

      mockPrisma.booking.findMany.mockResolvedValue([]);

      // Must throw has_remaining_balance exception
      await expect(
         service.apply('user-2', {
            project_title: 'Another Project',
            requested_amount: 50,
            justification: 'Need credit',
            supervisor_name: 'Dr. Active',
            supervisor_email: 'dr.active@um.edu.my',
         })
      ).rejects.toThrow(BadRequestException);
   });

   it('should ESCALATE Stage 2 to Deputy Dean UG when student supervisor is also HOD', async () => {
      mockPrisma.user.findUnique.mockImplementation((args: any) => {
         if (args.where.user_id === 'ug-student-1') {
            return Promise.resolve({
               user_id: 'ug-student-1',
               full_name: 'Student Ali',
               role: { role_name: 'UG_STUDENT' },
               role_id: 'role-ug',
               internal_user: {
                  faculty: { faculty_name: 'Faculty of Science' },
                  department: { department_name: 'Department of Physics' },
               },
            });
         }
         return Promise.resolve(null);
      });

      mockPrisma.user.findFirst.mockResolvedValue({
         user_id: 'hod-user-1',
         full_name: 'Prof. Dr. Tan (HOD)',
         email: 'tan@um.edu.my',
      });

      mockPrisma.creditRule.findFirst.mockResolvedValue({
         config_id: 'rule-ug',
         max_application: 3,
         max_credit_limit: new Prisma.Decimal(100),
         validity_type: 'SEMESTER',
      });

      mockPrisma.academicPeriod.findFirst.mockResolvedValue({ period_id: 'period-active' });
      mockPrisma.creditApplication.findMany.mockResolvedValue([]);
      mockPrisma.creditBalance.findUnique.mockResolvedValue(null);
      mockPrisma.booking.findMany.mockResolvedValue([]);

      mockPrisma.approvalWorkflowApplicantRole.findFirst.mockResolvedValue({
         workflow: {
            workflow_code: 'STUDENT_UG',
            stages: [
               { stage_order: 1, stage_id: 'stg-1', approvers: [] },
               {
                  stage_order: 2,
                  stage_id: 'stg-2',
                  approvers: [
                     {
                        faculty_name: 'Faculty of Science',
                        department_name: 'Department of Physics',
                        approver_position_code: 'HOD',
                        approver_user_id: 'hod-user-1',
                     },
                     {
                        faculty_name: 'Faculty of Science',
                        department_name: null,
                        approver_position_code: 'DEPUTY_DEAN_UG',
                        approver_user_id: 'deputy-dean-user-1',
                     },
                  ],
               },
               { stage_order: 3, stage_id: 'stg-3', approvers: [] },
            ],
         },
      });

      mockPrisma.creditApplicationStageReview.create.mockClear();

      await service.apply('ug-student-1', {
         project_title: 'Physics Research',
         requested_amount: 100,
         justification: 'Physics FYP',
         supervisor_name: 'Prof. Dr. Tan (HOD)',
         supervisor_email: 'tan@um.edu.my',
      });

      // Stage 2 should be escalated to deputy dean
      const stage2CreateCall = mockPrisma.creditApplicationStageReview.create.mock.calls.find(
         (c: any) => c[0].data.stage_order === 2
      );
      expect(stage2CreateCall).toBeDefined();
      expect(stage2CreateCall[0].data.assigned_approver_id).toBe('deputy-dean-user-1');
      expect(stage2CreateCall[0].data.status).toBe('WAITING');
   });

   it('should AUTO-SKIP Stage 2 when student supervisor is HOD and no Deputy Dean is configured (does not escalate to Dean)', async () => {
      mockPrisma.user.findUnique.mockImplementation((args: any) => {
         if (args.where.user_id === 'ug-student-2') {
            return Promise.resolve({
               user_id: 'ug-student-2',
               full_name: 'Student Siti',
               role: { role_name: 'UG_STUDENT' },
               role_id: 'role-ug',
               internal_user: {
                  faculty: { faculty_name: 'Faculty of Science' },
                  department: { department_name: 'Department of Physics' },
               },
            });
         }
         return Promise.resolve(null);
      });

      mockPrisma.user.findFirst.mockResolvedValue({
         user_id: 'hod-user-1',
         full_name: 'Prof. Dr. Tan (HOD)',
         email: 'tan@um.edu.my',
      });

      mockPrisma.creditRule.findFirst.mockResolvedValue({
         config_id: 'rule-ug',
         max_application: 3,
         max_credit_limit: new Prisma.Decimal(100),
         validity_type: 'SEMESTER',
      });

      mockPrisma.academicPeriod.findFirst.mockResolvedValue({ period_id: 'period-active' });
      mockPrisma.creditApplication.findMany.mockResolvedValue([]);
      mockPrisma.creditBalance.findUnique.mockResolvedValue(null);
      mockPrisma.booking.findMany.mockResolvedValue([]);

      mockPrisma.approvalWorkflowApplicantRole.findFirst.mockResolvedValue({
         workflow: {
            workflow_code: 'STUDENT_UG',
            stages: [
               { stage_order: 1, stage_id: 'stg-1', approvers: [] },
               {
                  stage_order: 2,
                  stage_id: 'stg-2',
                  // HOD configured (matching supervisor) + DEAN configured
                  approvers: [
                     {
                        faculty_name: 'Faculty of Science',
                        department_name: 'Department of Physics',
                        approver_position_code: 'HOD',
                        approver_user_id: 'hod-user-1',
                     },
                     {
                        faculty_name: 'Faculty of Science',
                        department_name: null,
                        approver_position_code: 'DEAN',
                        approver_user_id: 'dean-user-1',
                     },
                  ],
               },
               { stage_order: 3, stage_id: 'stg-3', approvers: [] },
            ],
         },
      });

      mockPrisma.approvalStageApprover.findFirst.mockResolvedValue(null);
      mockPrisma.creditApplicationStageReview.create.mockClear();

      await service.apply('ug-student-2', {
         project_title: 'Physics Research 2',
         requested_amount: 80,
         justification: 'Physics FYP 2',
         supervisor_name: 'Prof. Dr. Tan (HOD)',
         supervisor_email: 'tan@um.edu.my',
      });

      // Stage 2 should be SKIPPED (not escalated to Dean) with appropriate remark
      const stage2CreateCall = mockPrisma.creditApplicationStageReview.create.mock.calls.find(
         (c: any) => c[0].data.stage_order === 2
      );
      expect(stage2CreateCall).toBeDefined();
      expect(stage2CreateCall[0].data.status).toBe('SKIPPED');
      expect(stage2CreateCall[0].data.remarks).toBe('Skipped: Same approver as Stage 1');
      expect(stage2CreateCall[0].data.assigned_approver_id).toBeNull();
   });

   it('should REJECT review attempt if reviewer is the applicant themselves (anti-self-approval)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
         user_id: 'applicant-1',
         full_name: 'Self Reviewer',
         role: { role_name: 'STAFF' },
      });

      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-self-1',
         user_id: 'applicant-1',
         status: 'PENDING',
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'PENDING', assigned_approver_id: 'applicant-1' },
         ],
         user: { user_id: 'applicant-1', full_name: 'Self Reviewer' },
      });

      await expect(
         service.reviewStage('app-self-1', 'applicant-1', {
            decision: 'APPROVED' as any,
         })
      ).rejects.toThrow(BadRequestException);
   });

   it('should ADVANCE DIRECTLY to Stage 3 when Stage 1 is approved and Stage 2 was auto-skipped', async () => {
      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-skip-1',
         user_id: 'student-ali',
         status: 'PENDING',
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'PENDING', assigned_approver_id: 'hod-1' },
            { review_id: 'rev-2', stage_order: 2, status: 'SKIPPED', remarks: 'Skipped: Same approver as Stage 1' },
            { review_id: 'rev-3', stage_order: 3, status: 'WAITING', assigned_approver_id: null },
         ],
         user: { user_id: 'student-ali', full_name: 'Student Ali' },
      });

      mockPrisma.user.findUnique.mockResolvedValue({
         user_id: 'hod-1',
         full_name: 'Prof. Dr. Tan (HOD)',
         role: { role_name: 'STAFF' },
      });

      mockPrisma.creditApplicationStageReview.update.mockClear();

      await service.reviewStage('app-skip-1', 'hod-1', {
         decision: 'APPROVED' as any,
      });

      // Stage 1 should be set to APPROVED
      expect(mockPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { review_id: 'rev-1' },
            data: expect.objectContaining({ status: 'APPROVED' }),
         })
      );

      // Stage 3 should be advanced directly to PENDING (bypassing Stage 2!)
      expect(mockPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { review_id: 'rev-3' },
            data: expect.objectContaining({ status: 'PENDING' }),
         })
      );
   });

   it('should GRANDFATHER existing applications when credit rule max limit was lowered', async () => {
      // Application requested 500 when limit was 500, but rule limit is now lowered to 300
      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-gf-1',
         user_id: 'student-ali',
         status: 'PENDING',
         requested_amount: new Prisma.Decimal(500),
         rule_limit_at_submission: new Prisma.Decimal(500),
         credit_rule: {
            max_credit_limit: new Prisma.Decimal(300), // lowered rule limit
         },
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'APPROVED', assigned_approver_id: 'sv-1' },
            { review_id: 'rev-2', stage_order: 2, status: 'APPROVED', assigned_approver_id: 'hod-1' },
            { review_id: 'rev-3', stage_order: 3, status: 'PENDING', assigned_approver_id: null },
         ],
         user: { user_id: 'student-ali', full_name: 'Student Ali' },
      });

      mockPrisma.user.findUnique.mockResolvedValue({
         user_id: 'super-admin-1',
         full_name: 'Super Admin',
         role: { role_name: 'SUPER_ADMIN' },
      });

      // Approving for 450 (which exceeds current rule limit of 300, but is within grandfathered 500)
      await expect(
         service.reviewStage('app-gf-1', 'super-admin-1', {
            decision: 'APPROVED' as any,
            approved_amount: 450,
         })
      ).resolves.toBeDefined();

      // Attempting to approve 550 (which exceeds grandfathered requested limit of 500) should fail
      await expect(
         service.reviewStage('app-gf-1', 'super-admin-1', {
            decision: 'APPROVED' as any,
            approved_amount: 550,
         })
      ).rejects.toThrow(BadRequestException);
   });

   it('should DYNAMICALLY REFRESH Stage 2 approver to newly appointed HOD on Stage 1 approval', async () => {
      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-dyn-1',
         user_id: 'student-ali',
         status: 'PENDING',
         requested_amount: new Prisma.Decimal(200),
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'PENDING', assigned_approver_id: 'sv-1' },
            { review_id: 'rev-2', stage_order: 2, status: 'WAITING', stage_id: 'stage-2-id', assigned_approver_id: 'old-hod' },
            { review_id: 'rev-3', stage_order: 3, status: 'WAITING', stage_id: 'stage-3-id', assigned_approver_id: null },
         ],
         user: {
            user_id: 'student-ali',
            full_name: 'Student Ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         },
      });

      mockPrisma.user.findUnique
         .mockResolvedValueOnce({
            user_id: 'sv-1',
            full_name: 'Dr. Supervisor',
            role: { role_name: 'STAFF' },
         })
         .mockResolvedValueOnce({
            user_id: 'student-ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         });

      // Newly configured HOD in approvalStageApprover is 'new-hod-99'
      mockPrisma.approvalStageApprover.findMany.mockResolvedValue([
         {
            faculty_name: 'Science',
            department_name: 'Chemistry',
            approver_user_id: 'new-hod-99',
         },
      ]);

      mockPrisma.creditApplicationStageReview.update.mockClear();

      await service.reviewStage('app-dyn-1', 'sv-1', {
         decision: 'APPROVED' as any,
      });

      // Stage 2 must be updated with the newly appointed HOD 'new-hod-99'
      expect(mockPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { review_id: 'rev-2' },
            data: expect.objectContaining({
               status: 'PENDING',
               assigned_approver_id: 'new-hod-99',
            }),
         })
      );
   });

   it('should FALLBACK to Deputy Dean UG when Stage 2 approver was deleted while in transit', async () => {
      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-del-1',
         user_id: 'student-ali',
         status: 'PENDING',
         requested_amount: new Prisma.Decimal(200),
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'PENDING', assigned_approver_id: 'sv-1' },
            { review_id: 'rev-2', stage_order: 2, status: 'WAITING', stage_id: 'stage-2-id', assigned_approver_id: 'deleted-hod' },
            { review_id: 'rev-3', stage_order: 3, status: 'WAITING', stage_id: 'stage-3-id', assigned_approver_id: null },
         ],
         user: {
            user_id: 'student-ali',
            full_name: 'Student Ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         },
      });

      mockPrisma.user.findUnique
         .mockResolvedValueOnce({
            user_id: 'sv-1',
            full_name: 'Dr. Supervisor',
            role: { role_name: 'STAFF' },
         })
         .mockResolvedValueOnce({
            user_id: 'student-ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         });

      // No HOD found (deleted by admin), but Deputy Dean UG exists
      mockPrisma.approvalStageApprover.findMany.mockResolvedValue([]);
      mockPrisma.approvalStageApprover.findFirst.mockResolvedValue({
         approver_user_id: 'deputy-dean-ug-user',
         approver_position_code: 'DEPUTY_DEAN_UG',
      });

      mockPrisma.creditApplicationStageReview.update.mockClear();

      await service.reviewStage('app-del-1', 'sv-1', {
         decision: 'APPROVED' as any,
      });

      // Stage 2 should fallback to Deputy Dean UG
      expect(mockPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { review_id: 'rev-2' },
            data: expect.objectContaining({
               status: 'PENDING',
               assigned_approver_id: 'deputy-dean-ug-user',
            }),
         })
      );
   });

   it('should FALLBACK to Super Admin (RFaC) when approver was deleted and no Deputy Dean is configured', async () => {
      mockPrisma.creditApplication.findUnique.mockResolvedValue({
         credit_application_id: 'app-del-rfac-1',
         user_id: 'student-ali',
         status: 'PENDING',
         requested_amount: new Prisma.Decimal(200),
         stage_reviews: [
            { review_id: 'rev-1', stage_order: 1, status: 'PENDING', assigned_approver_id: 'sv-1' },
            { review_id: 'rev-2', stage_order: 2, status: 'WAITING', stage_id: 'stage-2-id', assigned_approver_id: 'deleted-hod' },
            { review_id: 'rev-3', stage_order: 3, status: 'WAITING', stage_id: 'stage-3-id', assigned_approver_id: null },
         ],
         user: {
            user_id: 'student-ali',
            full_name: 'Student Ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         },
      });

      mockPrisma.user.findUnique
         .mockResolvedValueOnce({
            user_id: 'sv-1',
            full_name: 'Dr. Supervisor',
            role: { role_name: 'STAFF' },
         })
         .mockResolvedValueOnce({
            user_id: 'student-ali',
            role: { role_name: 'UG_STUDENT' },
            internal_user: {
               faculty: { faculty_name: 'Science' },
               department: { department_name: 'Chemistry' },
            },
         });

      // Neither HOD nor Deputy Dean is configured
      mockPrisma.approvalStageApprover.findMany.mockResolvedValue([]);
      mockPrisma.approvalStageApprover.findFirst.mockResolvedValue(null);
      mockPrisma.user.findMany.mockResolvedValue([{ user_id: 'super-admin-user' }]);

      mockPrisma.creditApplicationStageReview.update.mockClear();

      await service.reviewStage('app-del-rfac-1', 'sv-1', {
         decision: 'APPROVED' as any,
      });

      // Stage 2 should fallback to unassigned (assigned_approver_id: null, status: PENDING) for Super Admin
      expect(mockPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { review_id: 'rev-2' },
            data: expect.objectContaining({
               status: 'PENDING',
               assigned_approver_id: null,
            }),
         })
      );

      // Notification sent to Super Admin
      expect(mockNotification.createCreditNotification).toHaveBeenCalledWith(
         'super-admin-user',
         expect.stringContaining('is missing a required approver'),
         'LIMS Notification: Missing Credit Approver Configuration',
         expect.stringContaining('is missing a required approver'),
         expect.any(String)
      );
   });
});
