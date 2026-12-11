import { Test, TestingModule } from '@nestjs/testing';
import { CreditConfigService } from './credit-config.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  Prisma,
  CreditValidityType,
  AcademicPeriodType,
  AcademicPeriodStatus,
} from '@prisma/client';

describe('CreditConfigService - Automatic Credit Control Module (UT-04-001 - UT-04-006)', () => {
  let creditConfigService: CreditConfigService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      creditRule: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      academicPeriod: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreditConfigService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    creditConfigService = module.get<CreditConfigService>(CreditConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-04-001: Create a credit rule for a user category
  // =========================================================================
  it('UT-04-001: Create a credit rule for a user category', async () => {
    mockPrisma.creditRule.findUnique.mockResolvedValue(null);
    mockPrisma.creditRule.create.mockResolvedValue({
      config_id: 'rule-pgr-01',
      user_category: 'PG_RESEARCH_STUDENT',
      max_credit_limit: new Prisma.Decimal(3000),
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
      max_lifetime_grants: 3,
    });

    const result = await creditConfigService.createRule({
      user_category: 'PG_RESEARCH_STUDENT' as any,
      max_credit_limit: 3000,
      validity_type: CreditValidityType.ACADEMIC_YEAR,
      max_application: 1,
      max_lifetime_grants: 3,
    });

    expect(result).toBeDefined();
    expect(result.user_category).toBe('PG_RESEARCH_STUDENT');
    expect(result.max_credit_limit).toEqual(new Prisma.Decimal(3000));
    expect(mockPrisma.creditRule.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_category: 'PG_RESEARCH_STUDENT',
          max_credit_limit: 3000,
          validity_type: CreditValidityType.ACADEMIC_YEAR,
          max_application: 1,
          max_lifetime_grants: 3,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-04-002: Add a credit rule for a user category that already has a rule
  // =========================================================================
  it('UT-04-002: Add a credit rule for a user category that already has a rule', async () => {
    mockPrisma.creditRule.findUnique.mockResolvedValue({
      config_id: 'existing-rule-id',
      user_category: 'PG_RESEARCH_STUDENT',
    });

    await expect(
      creditConfigService.createRule({
        user_category: 'PG_RESEARCH_STUDENT' as any,
        max_credit_limit: 3000,
        validity_type: CreditValidityType.ACADEMIC_YEAR,
        max_application: 1,
        max_lifetime_grants: 3,
      }),
    ).rejects.toMatchObject({
      response: { code: 'category_already_exists' },
    });
    expect(mockPrisma.creditRule.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-003: Update an existing credit rule
  // =========================================================================
  it('UT-04-003: Update an existing credit rule', async () => {
    mockPrisma.creditRule.findUnique.mockResolvedValue({
      config_id: 'rule-pgr-01',
      user_category: 'PG_RESEARCH_STUDENT',
      max_credit_limit: new Prisma.Decimal(3000),
    });

    mockPrisma.creditRule.update.mockResolvedValue({
      config_id: 'rule-pgr-01',
      user_category: 'PG_RESEARCH_STUDENT',
      max_credit_limit: new Prisma.Decimal(3500),
    });

    const result = await creditConfigService.updateRule('rule-pgr-01', {
      max_credit_limit: 3500,
    });

    expect(result.max_credit_limit).toEqual(new Prisma.Decimal(3500));
    expect(mockPrisma.creditRule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { config_id: 'rule-pgr-01' },
        data: expect.objectContaining({ max_credit_limit: 3500 }),
      }),
    );
  });

  // =========================================================================
  // UT-04-004: Create an academic period with valid dates
  // =========================================================================
  it('UT-04-004: Create an academic period with valid dates', async () => {
    mockPrisma.academicPeriod.create.mockResolvedValue({
      period_id: 'period-ay-2026',
      period_name: 'Academic Year 2026/2027',
      period_type: AcademicPeriodType.ACADEMIC_YEAR,
      start_date: new Date('2026-10-05'),
      end_date: new Date('2027-09-19'),
      status: AcademicPeriodStatus.ACTIVE,
    });

    const result = await creditConfigService.createPeriod({
      period_name: 'Academic Year 2026/2027',
      period_type: AcademicPeriodType.ACADEMIC_YEAR,
      start_date: '2026-10-05',
      end_date: '2027-09-19',
      status: AcademicPeriodStatus.ACTIVE,
    });

    expect(result).toBeDefined();
    expect(result.period_name).toBe('Academic Year 2026/2027');
    expect(result.status).toBe(AcademicPeriodStatus.ACTIVE);
    expect(mockPrisma.academicPeriod.create).toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-005: Create an academic period when the start date is after the end date
  // =========================================================================
  it('UT-04-005: Create an academic period when the start date is after the end date', async () => {
    await expect(
      creditConfigService.createPeriod({
        period_name: 'Academic Year 2026/2027',
        period_type: AcademicPeriodType.ACADEMIC_YEAR,
        start_date: '2027-09-19', // After end date!
        end_date: '2026-10-05',
        status: AcademicPeriodStatus.ACTIVE,
      }),
    ).rejects.toMatchObject({
      response: { code: 'start_date_after_end_date' },
    });
    expect(mockPrisma.academicPeriod.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-04-006: Activate an academic period when another period of the same type is active
  // =========================================================================
  it('UT-04-006: Activate an academic period when another period of the same type is active', async () => {
    mockPrisma.academicPeriod.findUnique.mockResolvedValue({
      period_id: 'period-ay-2027',
      period_name: 'Academic Year 2027/2028',
      period_type: AcademicPeriodType.ACADEMIC_YEAR,
      status: AcademicPeriodStatus.UPCOMING,
    });

    mockPrisma.academicPeriod.update.mockResolvedValue({
      period_id: 'period-ay-2027',
      status: AcademicPeriodStatus.ACTIVE,
    });

    const result = await creditConfigService.activatePeriod('period-ay-2027');

    expect(result.status).toBe(AcademicPeriodStatus.ACTIVE);
    // Previously active periods of same type updated to PASSED
    expect(mockPrisma.academicPeriod.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          period_type: AcademicPeriodType.ACADEMIC_YEAR,
          status: AcademicPeriodStatus.ACTIVE,
        }),
        data: { status: AcademicPeriodStatus.PASSED },
      }),
    );
  });
});
