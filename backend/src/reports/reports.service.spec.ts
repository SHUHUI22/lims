import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditStage, CommitteeDecisionOutcome, StarAuditStatus } from '@prisma/client';

describe('ReportsService - Module 9: Reporting Module', () => {
  let service: ReportsService;
  let mockPrisma: any;

  const mockSuperAdmin = {
    user_id: 'user-super-admin',
    email: 'superadmin@um.edu.my',
    role: 'SUPER_ADMIN',
  };

  const mockPtjAdmin = {
    user_id: 'user-ptj-admin',
    email: 'ptjadmin@um.edu.my',
    role: 'PTJ_ADMIN',
  };

  const mockLabAdmin = {
    user_id: 'user-lab-admin',
    email: 'labadmin@um.edu.my',
    role: 'LAB_ADMIN',
  };

  const labId = 'lab-infra-micro-01';
  const facultyId = 'fac-science';
  const equipmentId = 'eq-spec-01';

  beforeEach(async () => {
    mockPrisma = {
      internalUser: {
        findUnique: jest.fn().mockImplementation(({ where }: any) => {
          if (where.user_id === mockPtjAdmin.user_id) {
            return Promise.resolve({ faculty_id: facultyId });
          }
          return Promise.resolve(null);
        }),
      },
      labAdmin: {
        findMany: jest.fn().mockImplementation(({ where }: any) => {
          if (where.user_id === mockLabAdmin.user_id) {
            return Promise.resolve([{ lab_id: labId }]);
          }
          return Promise.resolve([]);
        }),
      },
      faculty: {
        findMany: jest.fn().mockResolvedValue([
          { faculty_id: facultyId, faculty_name: 'Faculty of Science' },
        ]),
      },
      laboratory: {
        findMany: jest.fn().mockResolvedValue([
          {
            lab_id: labId,
            lab_name: 'INFRA Microbiology',
            faculty_id: facultyId,
            faculty: { faculty_id: facultyId, faculty_name: 'Faculty of Science' },
          },
        ]),
        findUnique: jest.fn().mockResolvedValue({
          lab_id: labId,
          lab_name: 'INFRA Microbiology',
          faculty_id: facultyId,
          faculty: { faculty_id: facultyId, faculty_name: 'Faculty of Science' },
          department: { department_id: 'dept-bio', department_name: 'Department of Biological Sciences' },
        }),
      },
      equipment: {
        findMany: jest.fn().mockResolvedValue([
          {
            equipment_id: equipmentId,
            equipment_name: 'UV-Vis Spectrophotometer',
            tag_number: 'EQ-UV-001',
            status: 'AVAILABLE',
            charging_type: 'HOURLY',
            lab_id: labId,
            lab: {
              lab_name: 'INFRA Microbiology',
              faculty: { faculty_name: 'Faculty of Science' },
            },
            bookings: [],
          },
        ]),
      },
      booking: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      labAuditCycle: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      maintenanceRecord: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      calibrationRecord: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      breakdownRecord: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      surveyQuestion: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      starChecklistElement: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      creditTransaction: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      surveyResponse: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      starSafetyComplianceItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have ReportsService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-09-001: Load report filter options and restrict report access based on user role
  // =========================================================================
  it('UT-09-001: Load report filter options and restrict report access based on user role', async () => {
    // 1. Super Admin scope
    const superAdminFilters = await service.getFilterOptions(mockSuperAdmin);
    expect(superAdminFilters).toBeDefined();
    expect(superAdminFilters.user_scope.role).toBe('SUPER_ADMIN');
    expect(superAdminFilters.user_scope.fixed_faculty_id).toBeNull();
    expect(superAdminFilters.user_scope.fixed_lab_id).toBeNull();
    expect(superAdminFilters.user_scope.can_view_multiple_labs).toBe(true);
    expect(superAdminFilters.faculties).toHaveLength(1);
    expect(superAdminFilters.laboratories).toHaveLength(1);

    // 2. PTJ Admin scope (locked to Faculty of Science)
    const ptjAdminFilters = await service.getFilterOptions(mockPtjAdmin);
    expect(ptjAdminFilters).toBeDefined();
    expect(ptjAdminFilters.user_scope.role).toBe('PTJ_ADMIN');
    expect(ptjAdminFilters.user_scope.fixed_faculty_id).toBe(facultyId);

    // 3. Lab Admin scope (locked to INFRA Microbiology)
    const labAdminFilters = await service.getFilterOptions(mockLabAdmin);
    expect(labAdminFilters).toBeDefined();
    expect(labAdminFilters.user_scope.role).toBe('LAB_ADMIN');
    expect(labAdminFilters.user_scope.fixed_lab_id).toBe(labId);
  });

  // =========================================================================
  // UT-09-002: Generate booking report
  // =========================================================================
  it('UT-09-002: Generate booking report', async () => {
    mockPrisma.booking.findMany.mockResolvedValue([
      {
        booking_id: 'bk-01',
        booking_reference: 'BK-2026-001',
        date: new Date('2026-04-15T09:00:00.000Z'),
        start_time: '09:00',
        end_time: '11:00',
        status: 'COMPLETED',
        total_cost: 150.0,
        payment_method: 'CREDIT',
        equipment: {
          equipment_id: equipmentId,
          equipment_name: 'UV-Vis Spectrophotometer',
          tag_number: 'EQ-UV-001',
          lab: {
            lab_id: labId,
            lab_name: 'INFRA Microbiology',
            faculty: { faculty_name: 'Faculty of Science' },
          },
        },
        user: {
          user_id: 'usr-01',
          full_name: 'Dr. John Doe',
          email: 'john@um.edu.my',
          phone_number: '0123456789',
        },
      },
    ]);

    const result = await service.getBookingReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.summary).toBeDefined();
    expect(result.summary.total_bookings).toBe(1);
    expect(result.summary.completed).toBe(1);
    expect(result.charts).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].booking_id).toBe('bk-01');
    expect(result.records[0].laboratory).toBe('INFRA Microbiology');
  });

  // =========================================================================
  // UT-09-003: Generate equipment catalog report
  // =========================================================================
  it('UT-09-003: Generate equipment catalog report', async () => {
    mockPrisma.equipment.findMany.mockResolvedValue([
      {
        equipment_id: equipmentId,
        equipment_name: 'UV-Vis Spectrophotometer',
        tag_number: 'EQ-UV-001',
        status: 'AVAILABLE',
        charging_type: 'HOURLY',
        lab_id: labId,
        lab: {
          lab_name: 'INFRA Microbiology',
          faculty: { faculty_name: 'Faculty of Science' },
        },
        bookings: [
          {
            booking_id: 'bk-01',
            status: 'COMPLETED',
            start_time: '09:00',
            end_time: '11:00',
          },
        ],
      },
    ]);

    const result = await service.getEquipmentOverviewReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.charts.equipment_status).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].equipment_id).toBe(equipmentId);
    expect(result.records[0].equipment_name).toBe('UV-Vis Spectrophotometer');
  });

  // =========================================================================
  // UT-09-004: Generate equipment usage logs report
  // =========================================================================
  it('UT-09-004: Generate equipment usage logs report', async () => {
    mockPrisma.booking.findMany.mockResolvedValue([
      {
        booking_id: 'bk-01',
        booking_reference: 'BK-2026-001',
        date: new Date('2026-05-10T10:00:00.000Z'),
        start_time: '10:00',
        end_time: '12:00',
        status: 'COMPLETED',
        equipment: {
          equipment_id: equipmentId,
          equipment_name: 'UV-Vis Spectrophotometer',
          tag_number: 'EQ-UV-001',
          lab: {
            lab_name: 'INFRA Microbiology',
            faculty: { faculty_name: 'Faculty of Science' },
          },
        },
        user: {
          user_id: 'usr-01',
          full_name: 'Dr. John Doe',
          email: 'john@um.edu.my',
          role: { role_name: 'STAFF' },
          internal_user: { department: { department_name: 'Biological Sciences' } },
        },
        check_in_record: {
          check_in_time: new Date('2026-05-10T10:05:00.000Z'),
          check_out_time: new Date('2026-05-10T11:55:00.000Z'),
        },
      },
    ]);

    const result = await service.getEquipmentUsageLogsReport(mockLabAdmin, {
      lab_id: labId,
      equipment_id: equipmentId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.summary).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].booking_id).toBe('bk-01');
    expect(result.records[0].equipment).toBe('UV-Vis Spectrophotometer');
  });

  // =========================================================================
  // UT-09-005: Generate equipment maintenance history report
  // =========================================================================
  it('UT-09-005: Generate equipment maintenance history report', async () => {
    mockPrisma.maintenanceRecord.findMany.mockResolvedValue([
      {
        maintenance_id: 'maint-01',
        type: 'PREVENTIVE',
        date: new Date('2026-03-01'),
        performed_by: 'Scientific Care Sdn Bhd',
        cost: 450.0,
        status: 'COMPLETED',
        description: 'Quarterly optical alignment and filter replacement',
        equipment: {
          equipment_id: equipmentId,
          equipment_name: 'UV-Vis Spectrophotometer',
          tag_number: 'EQ-UV-001',
          lab: {
            lab_id: labId,
            lab_name: 'INFRA Microbiology',
            faculty: { faculty_name: 'Faculty of Science' },
          },
        },
      },
    ]);

    const result = await service.getEquipmentMaintenanceHistoryReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.charts.types_breakdown).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].maintenance_id).toBe('maint-01');
    expect(result.records[0].performed_by).toBe('Scientific Care Sdn Bhd');
  });

  // =========================================================================
  // UT-09-006: Generate equipment calibration history report
  // =========================================================================
  it('UT-09-006: Generate equipment calibration history report', async () => {
    mockPrisma.calibrationRecord.findMany.mockResolvedValue([
      {
        calibration_id: 'cal-01',
        equipment_id: equipmentId,
        certificate_no: 'CAL-2026-088',
        date: new Date('2026-02-15'),
        next_calibration: new Date('2027-02-15'),
        calibrated_by: 'National Metrology Institute of Malaysia (NMIM)',
        equipment: {
          equipment_id: equipmentId,
          equipment_name: 'UV-Vis Spectrophotometer',
          tag_number: 'EQ-UV-001',
          lab: {
            lab_id: labId,
            lab_name: 'INFRA Microbiology',
            faculty: { faculty_name: 'Faculty of Science' },
          },
        },
      },
    ]);

    const result = await service.getEquipmentCalibrationHistoryReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.charts.status_breakdown).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].calibration_id).toBe('cal-01');
    expect(result.records[0].certificate_no).toBe('CAL-2026-088');
  });

  // =========================================================================
  // UT-09-007: Generate equipment breakdown history report
  // =========================================================================
  it('UT-09-007: Generate equipment breakdown history report', async () => {
    mockPrisma.breakdownRecord.findMany.mockResolvedValue([
      {
        breakdown_id: 'brk-01',
        equipment_id: equipmentId,
        date_reported: new Date('2026-06-01'),
        status: 'RESOLVED',
        resolved_date: new Date('2026-06-03'),
        severity: 'MEDIUM',
        issue: 'Lamp failure during absorbance measurement',
        root_cause: 'Deuterium lamp reached end of lifetime',
        equipment: {
          equipment_id: equipmentId,
          equipment_name: 'UV-Vis Spectrophotometer',
          tag_number: 'EQ-UV-001',
          lab: {
            lab_id: labId,
            lab_name: 'INFRA Microbiology',
            faculty: { faculty_name: 'Faculty of Science' },
          },
        },
      },
    ]);

    const result = await service.getEquipmentBreakdownHistoryReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.charts.breakdown_status).toBeDefined();
    expect(result.records).toHaveLength(1);
    expect(result.records[0].breakdown_id).toBe('brk-01');
    expect(result.records[0].issue).toBe('Lamp failure during absorbance measurement');
    expect(result.records[0].status).toBe('RESOLVED');
  });

  // =========================================================================
  // UT-09-008: Generate credit report
  // =========================================================================
  it('UT-09-008: Generate credit report', async () => {
    mockPrisma.creditTransaction.findMany.mockResolvedValue([
      {
        transaction_id: 'tx-01',
        amount: 250.0,
        type: 'USAGE',
        created_at: new Date('2026-07-01'),
        booking: {
          equipment: {
            lab: {
              lab_name: 'INFRA Microbiology',
              faculty_id: facultyId,
              faculty: { faculty_name: 'Faculty of Science' },
            },
          },
        },
        user: {
          role: { role_name: 'STUDENT' },
          internal_user: { student_category: 'POSTGRADUATE' },
        },
      },
    ]);

    // Authorized PTJ Admin
    const result = await service.getCreditRevenueReport(mockPtjAdmin, {
      faculty_id: facultyId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.cards).toBeDefined();
    expect(result.charts).toBeDefined();

    // Unauthorized Lab Admin -> ForbiddenException
    await expect(
      service.getCreditRevenueReport(mockLabAdmin, {
        date_from: '2026-01-01',
        date_to: '2026-12-31',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  // =========================================================================
  // UT-09-009: Generate survey satisfaction report
  // =========================================================================
  it('UT-09-009: Generate survey satisfaction report', async () => {
    mockPrisma.surveyResponse.findMany.mockResolvedValue([
      {
        survey_response_id: 'srv-01',
        rating: 5,
        submitted_at: new Date('2026-08-01'),
        booking: {
          equipment: {
            lab_id: labId,
            lab: {
              lab_name: 'INFRA Microbiology',
              faculty: { faculty_name: 'Faculty of Science' },
            },
          },
        },
        answers: [
          { question: { question_text: 'Equipment condition' }, rating: 5 },
          { question: { question_text: 'Lab environment' }, rating: 5 },
        ],
      },
    ]);

    const result = await service.getSurveyReport(mockLabAdmin, {
      lab_id: labId,
      date_from: '2026-01-01',
      date_to: '2026-12-31',
    });

    expect(result).toBeDefined();
    expect(result.cards).toBeDefined();
    expect(result.cards.total_responses).toBe(1);
    expect(result.charts).toBeDefined();
    expect(result.records).toHaveLength(1);
  });

  // =========================================================================
  // UT-09-010: Generate STAR audit report
  // =========================================================================
  it('UT-09-010: Generate STAR audit report', async () => {
    mockPrisma.laboratory.findMany.mockResolvedValue([
      {
        lab_id: labId,
        lab_name: 'INFRA Microbiology',
        faculty: { faculty_name: 'Faculty of Science' },
        audit_cycles: [
          {
            audit_cycle_id: 'cycle-01',
            cycle_year: 2026,
            current_stage: AuditStage.COMMITTEE_DECISION,
            is_sc_pass: true,
            committee_decision: {
              decision: CommitteeDecisionOutcome.AWARD_AS_PROPOSED,
              awarded_star: 5.85,
            },
          },
        ],
      },
    ]);

    const result = await service.getStarReport(mockSuperAdmin, {
      faculty_id: facultyId,
      cycle_year: 2026,
    });

    expect(result).toBeDefined();
    expect(result.view_mode).toBe('ALL_LABS');
    expect(result.cycle_year).toBe(2026);
    expect(result.charts).toBeDefined();
    expect(result.charts?.star_rating_distribution).toBeDefined();
    expect(result.charts?.star_status_breakdown).toBeDefined();
    expect(result.records).toHaveLength(1);
  });

  // =========================================================================
  // UT-09-011: Generate STAR audit report for a single laboratory
  // =========================================================================
  it('UT-09-011: Generate STAR audit report for a single laboratory', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.COMMITTEE_DECISION,
      is_sc_pass: true,
      sc_passed_at: new Date('2026-03-01'),
      committee_decision: {
        decision: CommitteeDecisionOutcome.AWARD_AS_PROPOSED,
        proposed_star: 5.85,
        awarded_star: 5.85,
        meeting_date: new Date('2026-10-15'),
        valid_from: new Date('2026-10-15'),
        valid_until: new Date('2028-10-15'),
        recorder: { full_name: 'Super Admin', email: 'admin@um.edu.my' },
      },
      sc_responses: [],
      audits: [
        {
          stage: AuditStage.SELF_AUDIT,
          status: StarAuditStatus.SUBMITTED,
          element_scores: [],
        },
        {
          stage: AuditStage.VERIFICATION_AUDIT,
          status: StarAuditStatus.SUBMITTED,
          element_scores: [],
          assigned_auditor: { full_name: 'Dr. Alex Tan', email: 'alex@um.edu.my' },
        },
      ],
      rtps: [],
    });

    const result = await service.getStarReport(mockLabAdmin, {
      lab_id: labId,
      cycle_year: 2026,
    });

    expect(result).toBeDefined();
    expect(result.view_mode).toBe('SINGLE_LAB');
    expect(result.lab_profile?.lab_id).toBe(labId);
    expect(result.safety_compliance).toBeDefined();
    expect(result.checklist_audit).toBeDefined();
    expect(result.rtps).toBeDefined();
    expect(result.audit_summary).toBeDefined();
    expect(result.committee_decision).toBeDefined();
    expect(result.committee_decision?.final_awarded_rating).toBe('5.85');
  });

  // =========================================================================
  // UT-09-012: Prevent report generation when the start date is later than the end date
  // =========================================================================
  it('UT-09-012: Prevent report generation when the start date is later than the end date', async () => {
    await expect(
      service.getBookingReport(mockLabAdmin, {
        lab_id: labId,
        date_from: '2026-12-31',
        date_to: '2026-01-01',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.getBookingReport(mockLabAdmin, {
        lab_id: labId,
        date_from: '2026-12-31',
        date_to: '2026-01-01',
      }),
    ).rejects.toMatchObject({ response: { code: 'start_date_after_end_date' } });
  });

  // =========================================================================
  // UT-09-013: Export a generated report as a PDF
  // =========================================================================
  it('UT-09-013: Export a generated report as a PDF', () => {
    const mockReportData = {
      summary: { total_bookings: 10, completed: 8 },
      records: [
        { booking_id: 'bk-01', laboratory: 'INFRA Microbiology', cost: 150 },
      ],
    };

    const pdfExport = service.exportReportToPdf('Booking', mockReportData);

    expect(pdfExport).toBeDefined();
    expect(pdfExport.success).toBe(true);
    expect(pdfExport.format).toBe('PDF');
    expect(pdfExport.filename).toBe('UM_LIMS_Booking_Report.pdf');
    expect(pdfExport.records_count).toBe(1);
  });

  // =========================================================================
  // UT-09-014: Export a generated report as an Excel (XLSX) workbook
  // =========================================================================
  it('UT-09-014: Export a generated report as an Excel (XLSX) workbook', () => {
    const mockReportData = {
      summary: { total_bookings: 10, completed: 8 },
      records: [
        { booking_id: 'bk-01', laboratory: 'INFRA Microbiology', cost: 150 },
      ],
    };

    const xlsxExport = service.exportReportToXlsx('Booking', mockReportData);

    expect(xlsxExport).toBeDefined();
    expect(xlsxExport.success).toBe(true);
    expect(xlsxExport.format).toBe('XLSX');
    expect(xlsxExport.filename).toBe('UM_LIMS_Booking_Report.xlsx');
    expect(xlsxExport.sheets).toHaveLength(1);
    expect(xlsxExport.sheets[0].headers).toEqual(['booking_id', 'laboratory', 'cost']);
  });
});
