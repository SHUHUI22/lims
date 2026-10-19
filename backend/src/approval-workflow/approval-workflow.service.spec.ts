import { Test, TestingModule } from '@nestjs/testing';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

describe('ApprovalWorkflowService', () => {
   let service: ApprovalWorkflowService;
   let prisma: Partial<PrismaService>;

   const mockWorkflow = {
      workflow_id: 'wf-1',
      workflow_code: 'STUDENT',
      applicant_roles: [
         {
            applicant_role_id: 1,
            applicant_role: { role_id: 1, role_name: 'UG_STUDENT' },
         },
      ],
      stages: [
         {
            stage_id: 'stage-1',
            workflow_id: 'wf-1',
            stage_order: 1,
            approvers: [],
         },
      ],
   };

   beforeEach(async () => {
      prisma = {
         approvalWorkflow: {
            findMany: jest.fn().mockResolvedValue([mockWorkflow]),
            findFirst: jest.fn().mockResolvedValue(mockWorkflow),
         } as any,
         approvalStage: {
            findUnique: jest.fn().mockResolvedValue(mockWorkflow.stages[0]),
         } as any,
         approvalStageApprover: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn().mockResolvedValue({
               stage_approver_id: 'sa-1',
               stage_id: 'stage-1',
               faculty_name: 'Faculty of Science',
               approver_position_code: 'DEAN',
               approver_user: {
                  user_id: 'u-1',
                  full_name: 'Prof. Dr. ABC',
                  email: 'example@um.edu.my',
                  role: { role_id: 6, role_name: 'PTJ_ADMIN' },
               },
            }),
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
         } as any,
         user: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
               user_id: 'u-1',
               full_name: 'Prof. Dr. ABC',
               email: 'example@um.edu.my',
               role_id: 6,
               role: { role_id: 6, role_name: 'PTJ_ADMIN' },
            }),
         } as any,
         creditApplicationStageReview: {
            findMany: jest.fn().mockResolvedValue([]),
            update: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
         } as any,
         role: {
            findUnique: jest.fn().mockResolvedValue({ role_id: 6, role_name: 'PTJ_ADMIN' }),
         } as any,
      };

      const module: TestingModule = await Test.createTestingModule({
         providers: [
            ApprovalWorkflowService,
            { provide: PrismaService, useValue: prisma },
            {
               provide: NotificationService,
               useValue: { createCreditNotification: jest.fn().mockResolvedValue({}) },
            },
         ],
      }).compile();

      service = module.get<ApprovalWorkflowService>(ApprovalWorkflowService);
   });

   it('should fetch workflows list with roles and stages', async () => {
      const workflows = await service.getWorkflows();
      expect(workflows.length).toBe(1);
      expect(workflows[0].workflow_code).toBe('STUDENT');
      expect(workflows[0].applicant_roles[0].role_name).toBe('UG_STUDENT');
      expect(workflows[0].stages[0].stage_order).toBe(1);
   });

   it('should get workflow by id', async () => {
      const wf = await service.getWorkflowById('STUDENT');
      expect(wf.workflow_code).toBe('STUDENT');
   });

   it('should set stage approver and auto-provision user if not exists', async () => {
      const result = await service.setStageApprover('stage-1', {
         faculty_name: 'Faculty of Science',
         approver_position_code: 'DEAN',
         email: 'example@um.edu.my',
         full_name: 'Prof. Dr. ABC',
      });

      expect(result).toBeDefined();
      expect(result.approver_position_code).toBe('DEAN');
      expect(result.approver_user.email).toBe('example@um.edu.my');
   });

   it('should auto-link unassigned reviews (both PENDING and WAITING) and notify pending reviewer', async () => {
      const notificationService = (service as any).notificationService;
      const prismaAny = prisma as any;
      (prismaAny.creditApplicationStageReview.findMany as jest.Mock).mockResolvedValueOnce([
         {
            review_id: 'rev-pending',
            stage_order: 2,
            status: 'PENDING',
            assigned_approver_id: null,
            credit_application: {
               credit_application_id: 'app-pending-1',
               user: { full_name: 'Pending Student' },
               stage_reviews: [{ stage_order: 1, assigned_approver_id: 'other-sv' }],
            },
         },
         {
            review_id: 'rev-waiting',
            stage_order: 2,
            status: 'WAITING',
            assigned_approver_id: null,
            credit_application: {
               credit_application_id: 'app-waiting-1',
               user: { full_name: 'Waiting Student' },
               stage_reviews: [{ stage_order: 1, assigned_approver_id: 'other-sv' }],
            },
         },
      ]);

      await service.setStageApprover('stage-1', {
         faculty_name: 'Faculty of Science',
         approver_position_code: 'DEPUTY_DEAN_UG',
         email: 'deputy.ug@um.edu.my',
         full_name: 'Prof. Dr. Deputy Dean UG',
      });

      expect(prismaAny.creditApplicationStageReview.update).toHaveBeenCalledWith({
         where: { review_id: 'rev-pending' },
         data: { assigned_approver_id: 'u-1', stage_id: 'stage-1' },
      });
      expect(prismaAny.creditApplicationStageReview.update).toHaveBeenCalledWith({
         where: { review_id: 'rev-waiting' },
         data: { assigned_approver_id: 'u-1', stage_id: 'stage-1' },
      });
      expect(notificationService.createCreditNotification).toHaveBeenCalledWith(
         'u-1',
         expect.stringContaining('awaiting your review at Stage'),
         'LIMS Notification: Credit Application Awaiting Your Review',
         expect.stringContaining('awaiting your review at Stage'),
         expect.any(String)
      );
   });

   it('should delete stage approver', async () => {
      const result = await service.deleteStageApprover('stage-1', 'Faculty of Science');
      expect(result.success).toBe(true);
      expect(result.deleted_count).toBe(1);
   });

   it('should unassign in-flight pending reviews and notify Super Admin when approver is deleted (Situation 2)', async () => {
      const notificationService = (service as any).notificationService;
      const prismaAny = prisma as any;
      (prismaAny.approvalStageApprover.findMany as jest.Mock).mockResolvedValueOnce([
         {
            stage_approver_id: 'sa-1',
            approver_user_id: 'deleted-user-1',
         },
      ]);
      (prismaAny.creditApplicationStageReview.findMany as jest.Mock).mockResolvedValueOnce([
         {
            review_id: 'rev-pending-1',
            stage_order: 2,
            status: 'PENDING',
            assigned_approver_id: 'deleted-user-1',
            credit_application: {
               credit_application_id: 'app-12345678',
               user: {
                  full_name: 'Ali Student',
                  role: { role_name: 'UG_STUDENT' },
                  internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
               },
            },
         },
      ]);
      (prismaAny.user.findMany as jest.Mock) = jest.fn().mockResolvedValue([
         { user_id: 'super-admin-1' },
      ]);

      await service.deleteStageApprover('stage-1', 'Faculty of Science', 'sa-1');

      expect(prismaAny.creditApplicationStageReview.update).toHaveBeenCalledWith({
         where: { review_id: 'rev-pending-1' },
         data: { assigned_approver_id: null },
      });
      expect(notificationService.createCreditNotification).toHaveBeenCalledWith(
         'super-admin-1',
         expect.stringContaining('Faculty of Science is missing a required approver'),
         'LIMS Notification: Missing Credit Approver Configuration',
         expect.stringContaining('Faculty of Science is missing a required approver'),
         expect.any(String)
      );
   });

   it('should unassign WAITING reviews without notifying Super Admin prematurely (until advancement)', async () => {
      const notificationService = (service as any).notificationService;
      const prismaAny = prisma as any;
      (prismaAny.approvalStageApprover.findMany as jest.Mock).mockResolvedValueOnce([
         {
            stage_approver_id: 'sa-2',
            approver_user_id: 'deleted-user-2',
         },
      ]);
      (prismaAny.creditApplicationStageReview.findMany as jest.Mock).mockResolvedValueOnce([
         {
            review_id: 'rev-waiting-1',
            stage_order: 2,
            status: 'WAITING',
            assigned_approver_id: 'deleted-user-2',
            credit_application: {
               credit_application_id: 'app-87654321',
               user: {
                  full_name: 'Staff Researcher',
                  role: { role_name: 'STAFF' },
                  internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
               },
            },
         },
      ]);

      await service.deleteStageApprover('stage-1', 'Faculty of Science', 'sa-2');

      expect(prismaAny.creditApplicationStageReview.update).toHaveBeenCalledWith({
         where: { review_id: 'rev-waiting-1' },
         data: { assigned_approver_id: null },
      });
      // Should NOT notify Super Admin yet while in WAITING status
      expect(notificationService.createCreditNotification).not.toHaveBeenCalled();
   });
});
