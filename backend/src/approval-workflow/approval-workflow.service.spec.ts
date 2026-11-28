import { Test, TestingModule } from '@nestjs/testing';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

describe('ApprovalWorkflowService - Automatic Credit Control Module (UT-04-007 - UT-04-010)', () => {
   let service: ApprovalWorkflowService;
   let prisma: any;

   beforeEach(async () => {
      prisma = {
         approvalWorkflow: {
            findMany: jest.fn().mockResolvedValue([]),
            findFirst: jest.fn(),
         },
         approvalStage: {
            findUnique: jest.fn(),
         },
         approvalStageApprover: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn(),
            update: jest.fn(),
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
         },
         user: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn(),
         },
         creditApplicationStageReview: {
            findMany: jest.fn().mockResolvedValue([]),
            update: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
         },
         role: {
            findUnique: jest.fn().mockResolvedValue({ role_id: 6, role_name: 'PTJ_ADMIN' }),
         },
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

   afterEach(() => {
      jest.clearAllMocks();
   });

   // =========================================================================
   // UT-04-007: Assign an approver to a credit approval workflow stage
   // =========================================================================
   it('UT-04-007: Assign an approver to a credit approval workflow stage', async () => {
      prisma.approvalStage.findUnique.mockResolvedValue({
         stage_id: 'stage-staff-2',
         stage_order: 2,
         workflow: { workflow_code: 'STAFF', workflow_id: 'wf-staff' },
      });

      prisma.user.findUnique.mockResolvedValue({
         user_id: 'user-dean-science',
         email: 'dean.science@um.edu.my',
         full_name: 'Prof. Dr. Dean of Science',
         role: { role_name: 'PTJ_ADMIN' },
      });

      prisma.approvalStageApprover.findFirst.mockResolvedValue(null);
      prisma.approvalStageApprover.create.mockResolvedValue({
         stage_approver_id: 'sa-001',
         stage_id: 'stage-staff-2',
         faculty_name: 'Faculty of Science',
         approver_position_code: 'DEAN',
         approver_user: {
            user_id: 'user-dean-science',
            full_name: 'Prof. Dr. Dean of Science',
            email: 'dean.science@um.edu.my',
         },
      });

      const result = await service.setStageApprover('stage-staff-2', {
         faculty_name: 'Faculty of Science',
         approver_position_code: 'DEAN',
         email: 'dean.science@um.edu.my',
         full_name: 'Prof. Dr. Dean of Science',
      });

      expect(result).toBeDefined();
      expect(result.approver_position_code).toBe('DEAN');
      expect(prisma.approvalStageApprover.create).toHaveBeenCalled();
   });

   // =========================================================================
   // UT-04-008: Assign an approver who is already assigned to another stage
   // =========================================================================
   it('UT-04-008: Assign an approver who is already assigned to another stage of the same approval workflow and faculty', async () => {
      prisma.approvalStage.findUnique.mockResolvedValue({
         stage_id: 'stage-staff-2',
         stage_order: 2,
         workflow: { workflow_code: 'STAFF', workflow_id: 'wf-staff' },
      });

      prisma.user.findUnique.mockResolvedValue({
         user_id: 'user-approver-multi',
         email: 'approver@um.edu.my',
         full_name: 'Dr. Multi Stage',
      });

      prisma.approvalStageApprover.findFirst.mockResolvedValueOnce({
         stage_approver_id: 'sa-stage-1',
         stage_id: 'stage-staff-1',
         approver_user_id: 'user-approver-multi',
         faculty_name: 'Faculty of Science',
      });

      await expect(
         service.setStageApprover('stage-staff-2', {
            faculty_name: 'Faculty of Science',
            approver_position_code: 'DEAN',
            email: 'approver@um.edu.my',
            full_name: 'Dr. Multi Stage',
         }),
      ).rejects.toMatchObject({
         response: { code: 'same_person_multiple_stages' },
      });
   });

   // =========================================================================
   // UT-04-009: Assign an approver who is already assigned to the same stage
   // =========================================================================
   it('UT-04-009: Assign an approver who is already assigned to the same workflow stage and faculty', async () => {
      prisma.approvalStage.findUnique.mockResolvedValue({
         stage_id: 'stage-staff-2',
         stage_order: 2,
         workflow: { workflow_code: 'STAFF', workflow_id: 'wf-staff' },
      });

      prisma.user.findUnique.mockResolvedValue({
         user_id: 'user-dean-science',
         email: 'dean.science@um.edu.my',
         full_name: 'Prof. Dr. Dean of Science',
      });

      prisma.approvalStageApprover.findFirst
         .mockResolvedValueOnce(null) // other stage check
         .mockResolvedValueOnce({
            stage_approver_id: 'sa-existing',
            stage_id: 'stage-staff-2',
            faculty_name: 'Faculty of Science',
            approver_user_id: 'user-dean-science', // Same user
         });

      await expect(
         service.setStageApprover('stage-staff-2', {
            faculty_name: 'Faculty of Science',
            approver_position_code: 'DEAN',
            email: 'dean.science@um.edu.my',
            full_name: 'Prof. Dr. Dean of Science',
         }),
      ).rejects.toMatchObject({
         response: { code: 'identical_assignment' },
      });
   });

   // =========================================================================
   // UT-04-010: Assign a different approver to an occupied stage
   // =========================================================================
   it('UT-04-010: Assign a different approver to an approval workflow stage that already has an assigned approver', async () => {
      prisma.approvalStage.findUnique.mockResolvedValue({
         stage_id: 'stage-staff-2',
         stage_order: 2,
         workflow: { workflow_code: 'STAFF', workflow_id: 'wf-staff' },
      });

      prisma.user.findUnique.mockResolvedValue({
         user_id: 'user-siti-aminah',
         email: 'siti@um.edu.my',
         full_name: 'Dr. Siti Aminah',
      });

      prisma.approvalStageApprover.findFirst
         .mockResolvedValueOnce(null) // other stage check
         .mockResolvedValueOnce({
            stage_approver_id: 'sa-occupied',
            stage_id: 'stage-staff-2',
            faculty_name: 'Faculty of Science',
            approver_user_id: 'user-dean-science', // Occupied by someone else
         });

      await expect(
         service.setStageApprover('stage-staff-2', {
            faculty_name: 'Faculty of Science',
            approver_position_code: 'DEPUTY_DEAN_RESEARCH',
            email: 'siti@um.edu.my',
            full_name: 'Dr. Siti Aminah',
            is_edit: false,
         }),
      ).rejects.toMatchObject({
         response: { code: 'slot_already_occupied' },
      });
   });
});
