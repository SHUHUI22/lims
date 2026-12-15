import { Test, TestingModule } from '@nestjs/testing';
import { CreditApplicationService } from './credit-application.service';
import { BookingService } from '../booking/booking.service';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { MockUmService } from '../mock-um/mock-um.service';
import { Prisma, CreditValidityType, CreditTransactionType } from '@prisma/client';
import { ReviewDecision } from './dto/review-credit-application.dto';

describe('CreditApplicationService - Automatic Credit Control Module (UT-04-011 - UT-04-020)', () => {
  let creditApplicationService: CreditApplicationService;
  let bookingService: BookingService;
  let mPrisma: any;
  let mNotification: any;
  let mUm: any;
  let mStorage: any;

  beforeEach(async () => {
    mPrisma = {
      creditRule: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      academicPeriod: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      creditApplication: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
      },
      creditApplicationStageReview: {
        create: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      creditBalance: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      creditTransaction: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
      },
      booking: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({ role_id: 'role-ptj', role_name: 'PTJ_ADMIN' }),
      },
      approvalWorkflowApplicantRole: {
        findFirst: jest.fn(),
      },
      approvalStageApprover: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(mPrisma)),
    };

    mNotification = {
      dispatchNotification: jest.fn(),
      createNotification: jest.fn(),
      createCreditNotification: jest.fn().mockResolvedValue({}),
      createBookingNotification: jest.fn().mockResolvedValue({}),
    };

    mUm = {
      findStaffByEmail: jest.fn(),
      getStaffList: jest.fn().mockReturnValue([]),
    };

    mStorage = {
      uploadFile: jest.fn(),
      deleteFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreditApplicationService,
        BookingService,
        { provide: PrismaService, useValue: mPrisma },
        { provide: NotificationService, useValue: mNotification },
        { provide: MockUmService, useValue: mUm },
        { provide: StorageService, useValue: mStorage },
      ],
    }).compile();

    creditApplicationService = module.get<CreditApplicationService>(CreditApplicationService);
    bookingService = module.get<BookingService>(BookingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-04-011: Submit a credit application within the configured limit
  // =========================================================================
  it('UT-04-011: Submit a credit application within the configured limit', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-pgr-01',
      full_name: 'Ali Researcher',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      role_id: 'role-pgr',
      internal_user: {
        faculty: { faculty_name: 'Faculty of Science' },
        department: { department_name: 'Department of Chemistry' },
      },
    });

    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
    });

    mPrisma.academicPeriod.findFirst.mockResolvedValue({
      period_id: 'period-ay-2026',
      period_type: 'ACADEMIC_YEAR',
      status: 'ACTIVE',
      end_date: new Date('2027-09-19'),
    });

    mPrisma.creditApplication.count.mockResolvedValue(0);
    mPrisma.creditApplication.findFirst.mockResolvedValue(null);
    mPrisma.creditBalance.findUnique.mockResolvedValue(null);
    mPrisma.booking.findMany.mockResolvedValue([]);

    mPrisma.approvalWorkflowApplicantRole.findFirst.mockResolvedValue({
      workflow: {
        workflow_code: 'STUDENT_PG',
        stages: [
          { stage_order: 1, stage_id: 'stg-1', approvers: [] },
          {
            stage_order: 2,
            stage_id: 'stg-2',
            approvers: [
              {
                faculty_name: 'Faculty of Science',
                approver_position_code: 'DEPUTY_DEAN_PG',
                approver_user_id: 'user-deputy-dean',
              },
            ],
          },
          { stage_order: 3, stage_id: 'stg-3', approvers: [] },
        ],
      },
    });

    mPrisma.user.findFirst.mockResolvedValue({
      user_id: 'user-sv-tan',
      email: 'tan@um.edu.my',
      full_name: 'Prof. Dr. Tan',
    });

    const createdAppObj = {
      credit_application_id: 'app-valid-01',
      status: 'PENDING',
      project_title: 'Nanomaterial Characterisation Research',
      requested_amount: new Prisma.Decimal(3000),
      stage_reviews: [],
    };
    mPrisma.creditApplication.create.mockResolvedValue(createdAppObj);
    mPrisma.creditApplication.findUnique.mockResolvedValue(createdAppObj);

    const result = await creditApplicationService.apply('student-pgr-01', {
      project_title: 'Nanomaterial Characterisation Research',
      supervisor_name: 'Prof. Dr. Tan',
      supervisor_email: 'tan@um.edu.my',
      requested_amount: 3000,
      justification: 'Required for advanced spectroscopy analysis',
    });

    expect(result).toBeDefined();
    expect(result!.status).toBe('PENDING');
    expect(mPrisma.creditApplication.create).toHaveBeenCalled();
  });

  // A student's first stage is the supervisor, so the server rejects a student application without one
  it('UT-04-011b: Reject a student credit application without a supervisor', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-pgr-01',
      full_name: 'Ali Researcher',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      role_id: 'role-pgr',
      internal_user: {
        faculty: { faculty_name: 'Faculty of Science' },
        department: { department_name: 'Department of Chemistry' },
      },
    });
    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
    });
    mPrisma.academicPeriod.findFirst.mockResolvedValue({
      period_id: 'period-ay-2026',
      period_type: 'ACADEMIC_YEAR',
      status: 'ACTIVE',
      end_date: new Date('2027-09-19'),
    });
    mPrisma.creditApplication.count.mockResolvedValue(0);
    mPrisma.creditApplication.findFirst.mockResolvedValue(null);
    mPrisma.creditBalance.findUnique.mockResolvedValue(null);
    mPrisma.booking.findMany.mockResolvedValue([]);
    mPrisma.approvalWorkflowApplicantRole.findFirst.mockResolvedValue({
      workflow: { workflow_code: 'STUDENT_PG', stages: [] },
    });

    await expect(
      creditApplicationService.apply('student-pgr-01', {
        project_title: 'Nanomaterial Characterisation Research',
        requested_amount: 3000,
        justification: 'Required for advanced spectroscopy analysis',
      }),
    ).rejects.toMatchObject({ response: { code: 'supervisor_required' } });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-012: Apply for credit with an amount exceeding the maximum credit limit
  // =========================================================================
  it('UT-04-012: Apply for credit with an amount exceeding the maximum credit limit', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-pgr-01',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
    });

    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
    });

    await expect(
      creditApplicationService.apply('student-pgr-01', {
        project_title: 'Nanomaterial Characterisation Research',
        supervisor_name: 'Prof. Dr. Tan',
        supervisor_email: 'tan@um.edu.my',
        requested_amount: 9000,
        justification: 'Required for advanced spectroscopy analysis',
      }),
    ).rejects.toMatchObject({
      response: { code: 'amount_exceeds_limit' },
    });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-013: Attempt to apply for credit while having an active remaining credit balance
  // =========================================================================
  it('UT-04-013: Attempt to apply for credit while having an active remaining credit balance', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 90);

    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-has-balance',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
    });

    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
    });

    mPrisma.academicPeriod.findFirst.mockResolvedValue({
      period_id: 'period-active',
      status: 'ACTIVE',
    });

    mPrisma.creditBalance.findUnique.mockResolvedValue({
      user_id: 'student-has-balance',
      balance: new Prisma.Decimal(1000),
      total_approved: new Prisma.Decimal(1000),
      valid_until: futureDate,
    });

    mPrisma.creditApplication.findMany.mockImplementation((args: any) => {
      if (args?.where?.status === 'APPROVED') {
        return [{ approved_amount: new Prisma.Decimal(1000) }];
      }
      return [];
    });
    mPrisma.booking.findMany.mockResolvedValue([]);

    await expect(
      creditApplicationService.apply('student-has-balance', {
        project_title: 'Nanomaterial Characterisation Research',
        supervisor_name: 'Prof. Dr. Tan',
        requested_amount: 3000,
        justification: 'Need extra credit',
      }),
    ).rejects.toMatchObject({
      response: { code: 'has_remaining_balance' },
    });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-014: Attempt to apply for credit while a previous application is pending review
  // =========================================================================
  it('UT-04-014: Attempt to apply for credit while a previous application is pending review', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-has-pending',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
    });

    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
    });

    mPrisma.academicPeriod.findFirst.mockResolvedValue({
      period_id: 'period-active',
      status: 'ACTIVE',
    });

    mPrisma.creditApplication.findFirst.mockResolvedValue({
      credit_application_id: 'example-pending-credit-application',
      status: 'PENDING',
    });

    await expect(
      creditApplicationService.apply('student-has-pending', {
        project_title: 'Nanomaterial Characterisation Research',
        supervisor_name: 'Prof. Dr. Tan',
        requested_amount: 3000,
        justification: 'Submitting duplicate',
      }),
    ).rejects.toMatchObject({
      response: { code: 'pending_application_exists' },
    });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-015: Attempt to apply for credit when the maximum number of applications allowed for active academic period is reached
  // =========================================================================
  it('UT-04-015: Attempt to apply for credit when the maximum number of applications allowed for active academic period is reached', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-maxed-apps',
      role: { role_name: 'PG_RESEARCH_STUDENT' },
      internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
    });

    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-pgr',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
    });

    mPrisma.academicPeriod.findFirst.mockResolvedValue({
      period_id: 'period-active',
      status: 'ACTIVE',
    });

    mPrisma.creditApplication.count.mockResolvedValue(1);

    await expect(
      creditApplicationService.apply('student-maxed-apps', {
        project_title: 'Nanomaterial Characterisation Research',
        supervisor_name: 'Prof. Dr. Tan',
        requested_amount: 3000,
        justification: 'Applying over quota',
      }),
    ).rejects.toMatchObject({
      response: { code: 'max_applications_reached' },
    });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
  });

  it('UT-04-015b: Block a credit application and notify the Super Admin when no academic period is active', async () => {
    mPrisma.user.findUnique.mockResolvedValue({
      user_id: 'student-no-period',
      role: { role_name: 'UG_STUDENT' },
      internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
    });
    mPrisma.creditRule.findFirst.mockResolvedValue({
      config_id: 'rule-ug',
      max_credit_limit: new Prisma.Decimal(1000),
      validity_type: CreditValidityType.SEMESTER,
      max_application: 2,
    });
    mPrisma.academicPeriod.findFirst.mockResolvedValue(null);
    mPrisma.user.findMany.mockResolvedValue([{ user_id: 'super-admin-1' }]);

    await expect(
      creditApplicationService.apply('student-no-period', {
        project_title: 'Spectroscopy Study',
        supervisor_name: 'Prof. Dr. Tan',
        supervisor_email: 'tan@um.edu.my',
        requested_amount: 500,
        justification: 'No period configured yet',
      }),
    ).rejects.toMatchObject({
      response: { code: 'no_active_academic_period' },
    });
    expect(mPrisma.creditApplication.create).not.toHaveBeenCalled();
    expect(mNotification.createCreditNotification).toHaveBeenCalledWith(
      'super-admin-1',
      expect.objectContaining({ code: 'credit_no_active_period_blocked' }),
      expect.any(String),
      expect.any(String),
      expect.any(String),
    );
  });

  // =========================================================================
  // UT-04-016: Move a credit application to the next approval stage after approval
  // =========================================================================
  it('UT-04-016: Move a credit application to the next approval stage after approval', async () => {
    const applicationId = 'example-pending-credit-application';
    const reviewerUserId = 'user-sv-tan';

    mPrisma.creditApplication.findUnique.mockResolvedValue({
      credit_application_id: applicationId,
      status: 'PENDING',
      user_id: 'student-01',
      requested_amount: new Prisma.Decimal(3000),
      user: {
        full_name: 'Student Ali',
        role: { role_name: 'PG_RESEARCH_STUDENT' },
        internal_user: { faculty: { faculty_name: 'Faculty of Science' } },
      },
      stage_reviews: [
        {
          review_id: 'rev-stage-1',
          stage_order: 1,
          status: 'PENDING',
          assigned_approver_id: reviewerUserId,
        },
        {
          review_id: 'rev-stage-2',
          stage_order: 2,
          stage_id: 'stg-2',
          status: 'WAITING',
          assigned_approver_id: 'user-deputy-dean',
        },
        {
          review_id: 'rev-stage-3',
          stage_order: 3,
          stage_id: 'stg-3',
          status: 'WAITING',
          assigned_approver_id: null,
        },
      ],
    });

    mPrisma.user.findUnique.mockResolvedValue({
      user_id: reviewerUserId,
      full_name: 'Prof. Dr. Tan',
      role: { role_name: 'STAFF' },
    });

    const result = await creditApplicationService.reviewStage(applicationId, reviewerUserId, {
      decision: ReviewDecision.APPROVED,
      remarks: 'Verified research scope and objectives.',
    });

    expect(result).toBeDefined();
    expect(mPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { review_id: 'rev-stage-1' },
        data: expect.objectContaining({ status: 'APPROVED' }),
      }),
    );
    expect(mPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { review_id: 'rev-stage-2' },
        data: expect.objectContaining({ status: 'PENDING' }),
      }),
    );
  });

  // =========================================================================
  // UT-04-017: Reject a credit application and stop its remaining approval stages
  // =========================================================================
  it('UT-04-017: Reject a credit application and stop its remaining approval stages', async () => {
    const applicationId = 'example-pending-credit-application';
    const reviewerUserId = 'user-sv-tan';

    mPrisma.creditApplication.findUnique.mockResolvedValue({
      credit_application_id: applicationId,
      status: 'PENDING',
      user_id: 'student-01',
      user: {
        full_name: 'Student Ali',
        role: { role_name: 'PG_RESEARCH_STUDENT' },
      },
      stage_reviews: [
        {
          review_id: 'rev-stage-1',
          stage_order: 1,
          status: 'PENDING',
          assigned_approver_id: reviewerUserId,
        },
        {
          review_id: 'rev-stage-2',
          stage_order: 2,
          status: 'WAITING',
        },
      ],
    });

    mPrisma.user.findUnique.mockResolvedValue({
      user_id: reviewerUserId,
      full_name: 'Prof. Dr. Tan',
      role: { role_name: 'STAFF' },
    });

    const result = await creditApplicationService.reviewStage(applicationId, reviewerUserId, {
      decision: ReviewDecision.REJECTED,
      remarks: 'Insufficient justification provided for the requested budget.',
    });

    expect(result).toBeDefined();
    expect(mPrisma.creditApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { credit_application_id: applicationId },
        data: expect.objectContaining({ status: 'REJECTED' }),
      }),
    );
    expect(mPrisma.creditApplicationStageReview.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { review_id: 'rev-stage-2' },
        data: expect.objectContaining({ status: 'SKIPPED' }),
      }),
    );
  });

  // =========================================================================
  // UT-04-018: Final-stage approval grants credit and automatically allocates credit balance to the user
  // =========================================================================
  it('UT-04-018: Final-stage approval grants credit and automatically allocates credit balance to the user', async () => {
    const applicationId = 'example-pending-credit-application';
    const adminUserId = 'user-rfac-admin';

    mPrisma.creditApplication.findUnique.mockResolvedValue({
      credit_application_id: applicationId,
      status: 'PENDING',
      user_id: 'student-01',
      requested_amount: new Prisma.Decimal(3000),
      academic_period: {
        end_date: new Date('2027-09-19'),
      },
      user: {
        full_name: 'Student Ali',
        role: { role_name: 'PG_RESEARCH_STUDENT' },
      },
      stage_reviews: [
        {
          review_id: 'rev-final-stage',
          stage_order: 3,
          status: 'PENDING',
          assigned_approver_id: adminUserId,
        },
      ],
    });

    mPrisma.user.findUnique.mockResolvedValue({
      user_id: adminUserId,
      full_name: 'Super Admin',
      role: { role_name: 'SUPER_ADMIN' },
    });

    mPrisma.creditBalance.findUnique.mockResolvedValue(null);

    const result = await creditApplicationService.reviewStage(applicationId, adminUserId, {
      decision: ReviewDecision.APPROVED,
      approved_amount: 3000,
    });

    expect(result).toBeDefined();
    expect(mPrisma.creditApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { credit_application_id: applicationId },
        data: expect.objectContaining({
          status: 'APPROVED',
          approved_amount: new Prisma.Decimal(3000),
        }),
      }),
    );
    expect(mPrisma.creditBalance.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_id: 'student-01',
          balance: new Prisma.Decimal(3000),
          total_approved: new Prisma.Decimal(3000),
          valid_until: new Date('2027-09-19'),
        }),
      }),
    );
    expect(mPrisma.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_id: 'student-01',
          transaction_type: CreditTransactionType.TOP_UP,
          amount: new Prisma.Decimal(3000),
        }),
      }),
    );
  });

  // =========================================================================
  // UT-04-019: View credit balance, credit eligibility, credit application and transaction history
  // =========================================================================
  it('UT-04-019: View credit balance, credit eligibility, credit application and transaction history', async () => {
    const userId = 'student-view-history';
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 180);

    mPrisma.creditBalance.findUnique.mockResolvedValue({
      user_id: userId,
      balance: new Prisma.Decimal(2500),
      total_approved: new Prisma.Decimal(3000),
      total_used: new Prisma.Decimal(500),
      valid_until: futureDate,
    });

    mPrisma.creditApplication.findMany.mockImplementation((args: any) => {
      if (args?.where?.status === 'APPROVED') {
        return [
          {
            credit_application_id: 'app-approved-01',
            approved_amount: new Prisma.Decimal(3000),
            academic_period: { end_date: futureDate },
          },
        ];
      }
      return [
        {
          credit_application_id: 'app-approved-01',
          status: 'APPROVED',
          project_title: 'Nanomaterial Characterisation Research',
          requested_amount: new Prisma.Decimal(3000),
          approved_amount: new Prisma.Decimal(3000),
          academic_period: { period_name: 'Academic Year 2026/2027' },
        },
      ];
    });

    mPrisma.creditTransaction.findMany.mockResolvedValue([
      {
        transaction_id: 'tx-01',
        transaction_type: CreditTransactionType.TOP_UP,
        amount: new Prisma.Decimal(3000),
        balance_after: new Prisma.Decimal(3000),
      },
    ]);

    mPrisma.booking.findMany.mockResolvedValue([]);

    // 1. Fetch balance & validity overview
    const creditDetails = await bookingService.getUserCreditDetails(userId);
    expect(creditDetails.credit_balance).toBe(3000);
    expect(creditDetails.remaining_credit).toBe(3000);
    expect(creditDetails.is_expired).toBe(false);

    // 2. Fetch submitted credit applications history
    const applications = await creditApplicationService.getMyApplications(userId);
    expect(applications.length).toBeGreaterThan(0);
    expect(applications[0]!.status).toBe('APPROVED');

    // 3. Fetch credit transactions history
    const transactions = await creditApplicationService.getMyTransactions(userId);
    expect(transactions.length).toBeGreaterThan(0);
    expect(transactions[0]!.type).toBe(CreditTransactionType.TOP_UP);
  });

  // =========================================================================
  // UT-04-020: Expire unused credit balance and record an expiration transaction
  // =========================================================================
  it('UT-04-020: Expire unused credit balance and record an expiration transaction when validity period has ended', async () => {
    const userId = 'student-expired-credit';
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 30);

    mPrisma.creditBalance.findUnique.mockResolvedValue({
      user_id: userId,
      balance: new Prisma.Decimal(50),
      total_approved: new Prisma.Decimal(3000),
      total_used: new Prisma.Decimal(2950),
      valid_until: pastDate,
    });

    mPrisma.creditApplication.findMany.mockImplementation((args: any) => {
      if (args?.where?.status === 'APPROVED') {
        return [
          {
            credit_application_id: 'app-old-01',
            approved_amount: new Prisma.Decimal(3000),
            academic_period: { end_date: pastDate },
          },
        ];
      }
      return [];
    });
    mPrisma.booking.findMany.mockResolvedValue([]);

    const details = await bookingService.getUserCreditDetails(userId);

    expect(details.remaining_credit).toBe(0);
    expect(details.is_expired).toBe(true);
    expect(details.expired_amount).toBe(50);

    expect(mPrisma.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_id: userId,
          transaction_type: CreditTransactionType.EXPIRED,
          amount: new Prisma.Decimal(50),
          balance_after: new Prisma.Decimal(0),
        }),
      }),
    );
  });
});
