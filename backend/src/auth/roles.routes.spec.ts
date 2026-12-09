import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ROLES_KEY } from './roles.decorator';
import { RolesGuard } from './roles.guard';
import { ApprovalWorkflowController } from '../approval-workflow/approval-workflow.controller';
import { BookingController } from '../booking/booking.controller';
import { CreditApplicationController } from '../credit-application/credit-application.controller';
import { CreditConfigController } from '../credit-config/credit-config.controller';
import { EquipmentManagementController } from '../equipment-management/equipment-management.controller';
import { ManageLabsController } from '../manage-labs/manage-labs.controller';
import { DirectoryAliasController } from '../people-directory/directory-alias.controller';
import { PeopleDirectoryController } from '../people-directory/people-directory.controller';
import { ResultsController } from '../results/results.controller';
import { StarController } from '../star/star.controller';
import { SurveysController } from '../surveys/surveys.controller';

// every role-restricted route, and who may call it
const SA = ['SUPER_ADMIN'];
const SA_LA = ['SUPER_ADMIN', 'LAB_ADMIN'];
const SA_PTJ = ['SUPER_ADMIN', 'PTJ_ADMIN'];

type Controller = { prototype: object };
const cases: [Controller, string, string[]][] = [
   [ApprovalWorkflowController, 'setStageApprover', SA],
   [ApprovalWorkflowController, 'deleteStageApprover', SA],
   [
      CreditApplicationController,
      'apply',
      ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF'],
   ],
   [CreditConfigController, 'createRule', SA],
   [CreditConfigController, 'updateRule', SA],
   [CreditConfigController, 'deleteRule', SA],
   [CreditConfigController, 'createPeriod', SA],
   [CreditConfigController, 'updatePeriod', SA],
   [CreditConfigController, 'deletePeriod', SA],
   [CreditConfigController, 'activatePeriod', SA],
   [ManageLabsController, 'getLabs', SA],
   [ManageLabsController, 'getFaculties', SA],
   [ManageLabsController, 'getDepartments', SA],
   [ManageLabsController, 'createLab', SA],
   [ManageLabsController, 'updateLab', SA],
   [ManageLabsController, 'deleteLab', SA],
   [ManageLabsController, 'assignAdmin', SA],
   [ManageLabsController, 'unassignAdmin', SA],
   [DirectoryAliasController, 'search', SA],
   [PeopleDirectoryController, 'search', SA],
   [SurveysController, 'getAllQuestionsForAdmin', SA],
   [SurveysController, 'createQuestion', SA],
   [SurveysController, 'updateQuestion', SA],
   [SurveysController, 'toggleQuestionActive', SA],
   [ResultsController, 'getAdminCompletedBookings', SA_LA],
   [ResultsController, 'uploadResult', SA_LA],
   [BookingController, 'getAdminApplications', SA_LA],
   [BookingController, 'decideBooking', SA_LA],
   [BookingController, 'deleteBooking', SA_LA],
   [EquipmentManagementController, 'listEquipments', SA_LA],
   [EquipmentManagementController, 'getEquipment', SA_LA],
   [EquipmentManagementController, 'createEquipment', SA_LA],
   [EquipmentManagementController, 'updateEquipment', SA_LA],
   [EquipmentManagementController, 'regenerateQr', SA_LA],
   [EquipmentManagementController, 'deleteEquipment', SA_LA],
   [StarController, 'getMonitoringOverview', SA_PTJ],
   [StarController, 'verifyRtp', SA],
   [StarController, 'requestRtpRevision', SA],
   [StarController, 'recordCommitteeDecision', SA],
   [StarController, 'requestReaudit', SA],
   [StarController, 'getEligibleAuditors', SA],
   [StarController, 'assignVerificationAuditor', SA],
];

describe('role-restricted routes', () => {
   const reflector = new Reflector();

   it.each(cases.map(([c, m, r]) => [(c as { name?: string }).name, m, r, c] as const))(
      '%s.%s allows only %j',
      (_name, method, roles, controller) => {
         const handler = (controller.prototype as Record<string, () => unknown>)[method];
         expect(handler).toBeDefined();

         expect(reflector.get<string[]>(ROLES_KEY, handler)).toEqual(roles);

         // RolesGuard must run on the route (method guards) or on the whole controller
         const guards = [
            ...((Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[]) ?? []),
            ...((Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[]) ?? []),
         ];
         expect(guards).toContain(RolesGuard);
      }
   );
});
