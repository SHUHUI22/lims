import { Test, TestingModule } from '@nestjs/testing';
import { StarService } from './star.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  AuditStage,
  CommitteeDecisionOutcome,
  StarRtpStatus,
  StarAuditStatus,
} from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('StarService - Module 8: STAR Audit Module', () => {
  let service: StarService;
  let mockPrisma: any;
  let mockStorage: any;

  const mockSuperAdmin = { user_id: 'super-01', role: 'SUPER_ADMIN' };
  const mockLabAdmin = { user_id: 'admin-01', role: 'LAB_ADMIN' };
  const mockPtjAdmin = { user_id: 'ptj-01', role: 'PTJ_ADMIN' };
  const mockAuditor = { user_id: 'auditor-01', role: 'LAB_ADMIN' };

  const labId = 'lab-infra-micro-01';
  const defaultLab = {
    lab_id: labId,
    lab_name: 'INFRA Microbiology',
    faculty_id: 'fac-science',
    faculty: { faculty_name: 'Faculty of Science' },
    department: { department_name: 'Microbiology' },
  };

  beforeEach(async () => {
    mockPrisma = {
      laboratory: {
        findUnique: jest.fn().mockResolvedValue(defaultLab),
        findMany: jest.fn().mockResolvedValue([]),
      },
      labAuditCycle: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      starAudit: {
        findUnique: jest.fn().mockImplementation(({ where }: any) => {
          return Promise.resolve({
            audit_id: 'audit-sa-01',
            stage: where?.audit_cycle_id_stage?.stage || AuditStage.SELF_AUDIT,
            status: StarAuditStatus.IN_PROGRESS,
            responses: [],
            element_scores: [],
          });
        }),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ audit_id: 'audit-sa-01', stage: AuditStage.SELF_AUDIT }),
        update: jest.fn().mockResolvedValue({ audit_id: 'audit-sa-01' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      starSafetyComplianceItem: {
        count: jest.fn().mockResolvedValue(15),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        upsert: jest.fn().mockResolvedValue({}),
      },
      starSafetyComplianceResponse: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 15 }),
        upsert: jest.fn().mockResolvedValue({ sc_response_id: 'sc-resp-01' }),
        delete: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      starAuditResponse: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 158 }),
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      starChecklistElement: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      starChecklistItem: {
        count: jest.fn().mockResolvedValue(158),
        findMany: jest.fn().mockResolvedValue([]),
      },
      starRtp: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.OPEN }),
        update: jest.fn().mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.COMPLETED }),
        upsert: jest.fn().mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.OPEN }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      starElementScore: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      starAuditHistory: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ history_id: 'hist-01' }),
      },
      starAuditHistorySnapshot: {
        create: jest.fn().mockResolvedValue({}),
      },
      starCommitteeDecision: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({
          decision_id: 'dec-01',
          awarded_star: 5.85,
          valid_from: new Date('2026-10-15T00:00:00.000Z'),
          valid_until: new Date('2028-10-15T00:00:00.000Z'),
        }),
      },
      internalUser: {
        findUnique: jest.fn(),
      },
      labAdmin: {
        findUnique: jest.fn().mockResolvedValue({ lab_id: labId, user_id: mockLabAdmin.user_id }),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb) => cb(mockPrisma)),
    };

    mockStorage = {
      deleteFile: jest.fn(),
      uploadFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StarService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<StarService>(StarService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have StarService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-08-001: Save safety compliance responses as a draft with partial responses
  // =========================================================================
  it('UT-08-001: Save safety compliance responses as a draft with partial responses', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    });

    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [
        { sc_item_id: 'sc-01', is_violate: false, remark: null, evidence_url: null },
      ],
    };

    const result = await service.saveDraft(mockLabAdmin, dto);

    expect(result).toBeDefined();
    expect(result.cycle).toBeDefined();
    expect(result.stats).toBeDefined();
    expect(mockPrisma.starSafetyComplianceResponse.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          audit_cycle_id_sc_item_id: { audit_cycle_id: 'cycle-01', sc_item_id: 'sc-01' },
        }),
        create: expect.objectContaining({ is_violate: false }),
      }),
    );
  });

  describe('clearing a safety compliance answer', () => {
    const clearDto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [{ sc_item_id: 'sc-01', is_violate: null, remark: null, evidence_url: null }],
    };

    beforeEach(() => {
      mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
        audit_cycle_id: 'cycle-01',
        lab_id: labId,
        cycle_year: 2026,
        current_stage: AuditStage.SAFETY_COMPLIANCE,
      });
      mockPrisma.starSafetyComplianceResponse.findUnique.mockResolvedValue({
        sc_response_id: 'sc-resp-01',
        is_violate: true,
        remark: null,
        evidence_url: null,
      });
    });

    it('keeps the record with an empty answer so a verified RTP is kept', async () => {
      mockPrisma.starRtp.findUnique.mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.VERIFIED });

      await service.saveDraft(mockLabAdmin, clearDto);

      expect(mockPrisma.starSafetyComplianceResponse.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { sc_response_id: 'sc-resp-01' },
          data: expect.objectContaining({ is_violate: null }),
        }),
      );
      expect(mockPrisma.starSafetyComplianceResponse.delete).not.toHaveBeenCalled();
      expect(mockPrisma.starRtp.delete).not.toHaveBeenCalled();
    });

    it('deletes the record, and with it the RTP, when the RTP is not verified', async () => {
      mockPrisma.starRtp.findUnique.mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.OPEN });

      await service.saveDraft(mockLabAdmin, clearDto);

      expect(mockPrisma.starSafetyComplianceResponse.delete).toHaveBeenCalledWith({
        where: { sc_response_id: 'sc-resp-01' },
      });
      expect(mockPrisma.starSafetyComplianceResponse.update).not.toHaveBeenCalled();
    });

    it('counts only answered records when checking that all items are answered', async () => {
      mockPrisma.starRtp.findUnique.mockResolvedValue({ rtp_id: 'rtp-01', status: StarRtpStatus.VERIFIED });

      await service.saveDraft(mockLabAdmin, clearDto);

      expect(mockPrisma.starSafetyComplianceResponse.count).toHaveBeenCalledWith({
        where: { audit_cycle_id: 'cycle-01', is_violate: { not: null } },
      });
    });
  });

  // =========================================================================
  // UT-08-002: Prevent submission of safety compliance when required items are incomplete
  // =========================================================================
  it('UT-08-002: Prevent submission of safety compliance when required items are incomplete', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    });
    mockPrisma.starSafetyComplianceItem.count.mockResolvedValue(15);

    // Only 1 item supplied instead of required 15
    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [
        { sc_item_id: 'sc-01', is_violate: false, remark: null, evidence_url: null },
      ],
    };

    await expect(service.submitSafetyCompliance(mockLabAdmin, dto)).rejects.toThrow(BadRequestException);
    await expect(service.submitSafetyCompliance(mockLabAdmin, dto)).rejects.toMatchObject({
      response: { code: 'star_sc_incomplete', params: { count: 15 } },
    });
  });

  // =========================================================================
  // UT-08-003: Submit completed safety compliance check with no violations
  // =========================================================================
  it('UT-08-003: Submit completed safety compliance check with no violations', async () => {
    const cycle = {
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    };
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue(cycle);
    mockPrisma.starSafetyComplianceItem.count.mockResolvedValue(15);

    const responses = Array.from({ length: 15 }, (_, i) => ({
      sc_item_id: `sc-${i + 1}`,
      is_violate: false,
      remark: null,
      evidence_url: null,
    }));

    mockPrisma.labAuditCycle.update.mockResolvedValue({
      ...cycle,
      is_sc_pass: true,
      current_stage: AuditStage.SELF_AUDIT,
    });

    const result = await service.submitSafetyCompliance(mockLabAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      responses,
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.is_sc_pass).toBe(true);
    expect(mockPrisma.labAuditCycle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          is_sc_pass: true,
          current_stage: AuditStage.SELF_AUDIT,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-004: Create a RTP for each safety compliance item marked as violation
  // =========================================================================
  it('UT-08-004: Create a RTP for each safety compliance item marked as violation', async () => {
    const cycle = {
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    };
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue(cycle);
    mockPrisma.starSafetyComplianceItem.count.mockResolvedValue(15);

    const responses = Array.from({ length: 15 }, (_, i) => ({
      sc_item_id: `sc-${i + 1}`,
      is_violate: i === 0, // Item 1 is violation
      remark: i === 0 ? 'Fire extinguisher obstructed' : null,
      evidence_url: null,
    }));

    mockPrisma.starSafetyComplianceResponse.upsert.mockResolvedValue({
      sc_response_id: 'resp-sc-01',
      sc_item_id: 'sc-1',
      is_violate: true,
    });
    mockPrisma.starRtp.findUnique.mockResolvedValue(null);
    mockPrisma.starRtp.upsert.mockResolvedValue({
      rtp_id: 'rtp-sc-01',
      status: StarRtpStatus.OPEN,
    });
    mockPrisma.starRtp.count.mockResolvedValue(1);

    mockPrisma.labAuditCycle.update.mockResolvedValue({
      ...cycle,
      is_sc_pass: false,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    });

    const result = await service.submitSafetyCompliance(mockLabAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      responses,
    });

    expect(result).toBeDefined();
    expect(result.is_sc_pass).toBe(false);
    expect(mockPrisma.starRtp.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sc_response_id: 'resp-sc-01' },
        create: expect.objectContaining({
          status: StarRtpStatus.OPEN,
          sc_response_id: 'resp-sc-01',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-005: Save self-audit checklist responses as draft with partial responses
  // =========================================================================
  it('UT-08-005: Save self-audit checklist responses as draft with partial responses', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SELF_AUDIT,
      audits: [{ audit_id: 'audit-sa-01', stage: AuditStage.SELF_AUDIT }],
    });
    mockPrisma.starAudit.findUnique.mockResolvedValue({
      audit_id: 'audit-sa-01',
      stage: AuditStage.SELF_AUDIT,
      responses: [],
      element_scores: [],
    });

    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [
        { checklist_item_id: 'item-A1', audit_response: 'YES' as const, remark: 'Compliant' },
      ],
    };

    const result = await service.saveSelfAuditDraft(mockLabAdmin, dto);

    expect(result).toBeDefined();
    expect(result.cycle).toBeDefined();
    expect(result.summary).toBeDefined();
    expect(mockPrisma.starAuditResponse.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          checklist_item_id: 'item-A1',
          audit_response: 'YES',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-006: Prevent submission of self-audit when checklist items are incomplete
  // =========================================================================
  it('UT-08-006: Prevent submission of self-audit when checklist items are incomplete', async () => {
    jest.spyOn(service, 'saveSelfAuditDraft').mockResolvedValue({ success: true } as any);
    jest.spyOn(service, 'getSelfAuditOverview').mockResolvedValue({
      summary: {
        is_all_answered: false,
        unanswered_count: 143,
      },
    } as any);

    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [{ checklist_item_id: 'item-A1', audit_response: 'YES' as const }],
    };

    await expect(service.submitSelfAudit(mockLabAdmin, dto)).rejects.toThrow(BadRequestException);
    await expect(service.submitSelfAudit(mockLabAdmin, dto)).rejects.toMatchObject({
      response: { code: 'star_self_audit_incomplete' },
    });
  });

  // =========================================================================
  // UT-08-007: Submit completed self-audit
  // =========================================================================
  it('UT-08-007: Submit completed self-audit', async () => {
    jest.spyOn(service, 'saveSelfAuditDraft').mockResolvedValue({ success: true } as any);
    jest.spyOn(service, 'getSelfAuditOverview').mockResolvedValue({
      summary: {
        is_all_answered: true,
        unanswered_count: 0,
      },
      cycle: { audit_cycle_id: 'cycle-01' },
      audit: { audit_id: 'audit-sa-01' },
    } as any);
    mockPrisma.starRtp.count.mockResolvedValue(0);
    mockPrisma.starSafetyComplianceResponse.count.mockResolvedValue(0);
    mockPrisma.starAudit.update.mockResolvedValue({
      audit_id: 'audit-sa-01',
      status: StarAuditStatus.SUBMITTED,
    });

    const result = await service.submitSelfAudit(mockLabAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      responses: [],
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(mockPrisma.starAudit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { audit_id: 'audit-sa-01' },
        data: expect.objectContaining({ status: StarAuditStatus.SUBMITTED }),
      }),
    );
  });

  // =========================================================================
  // UT-08-008: Submit a RTP with corrective action details and evidence
  // =========================================================================
  it('UT-08-008: Submit a RTP with corrective action details and evidence', async () => {
    const rtpId = 'rtp-01';
    mockPrisma.starRtp.findUnique.mockResolvedValue({
      rtp_id: rtpId,
      issue_description: 'Staff entered without complete PPE',
      corrective_action: 'Conducted PPE briefing',
      responsible_user_id: mockLabAdmin.user_id,
      target_date: new Date('2026-11-30'),
      status: StarRtpStatus.OPEN,
      audit_cycle: { lab_id: labId },
    });

    // 1. Update RTP Plan
    mockPrisma.starRtp.update.mockResolvedValue({
      rtp_id: rtpId,
      issue_description: 'Staff entered without complete PPE',
      corrective_action: 'Conducted PPE briefing',
      responsible_user_id: mockLabAdmin.user_id,
      target_date: new Date('2026-11-30'),
      status: StarRtpStatus.OPEN,
    });

    const planResult = await service.updateRtpPlan(rtpId, mockLabAdmin, {
      issue_description: 'Staff entered without complete PPE',
      corrective_action: 'Conducted PPE briefing',
      target_date: '2026-11-30',
    });

    expect(planResult).toBeDefined();
    expect(planResult.success).toBe(true);

    // 2. Complete RTP with proof
    mockPrisma.starRtp.update.mockResolvedValue({
      rtp_id: rtpId,
      status: StarRtpStatus.COMPLETED,
      completion_date: new Date('2026-11-29'),
      fix_evidence_url: '/uploads/star/rtp/ppe_training.jpg',
    });

    const completeResult = await service.completeRtp(rtpId, mockLabAdmin, {
      completion_date: '2026-11-29',
      fix_evidence_url: '/uploads/star/rtp/ppe_training.jpg',
      completion_remark: 'Reinforced PPE requirements before work',
    });

    expect(completeResult).toBeDefined();
    expect(completeResult.success).toBe(true);
    expect(completeResult.rtp?.status).toBe(StarRtpStatus.COMPLETED);
    expect(mockPrisma.starRtp.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rtp_id: rtpId },
        data: expect.objectContaining({ status: StarRtpStatus.COMPLETED }),
      }),
    );
  });

  // =========================================================================
  // UT-08-009: Review and verify a completed RTP
  // =========================================================================
  it('UT-08-009: Review and verify a completed RTP', async () => {
    const rtpId = 'rtp-01';
    mockPrisma.starRtp.findUnique.mockResolvedValue({
      rtp_id: rtpId,
      status: StarRtpStatus.COMPLETED,
      audit_cycle: { lab_id: labId, current_stage: AuditStage.SAFETY_COMPLIANCE },
    });

    mockPrisma.starRtp.update.mockResolvedValue({
      rtp_id: rtpId,
      status: StarRtpStatus.VERIFIED,
      verified_by: mockSuperAdmin.user_id,
    });

    const result = await service.verifyRtp(rtpId, mockSuperAdmin, {
      verification_remark: 'Evidence verified and confirmed compliant.',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.rtp?.status).toBe(StarRtpStatus.VERIFIED);
    expect(mockPrisma.starRtp.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rtp_id: rtpId },
        data: expect.objectContaining({ status: StarRtpStatus.VERIFIED }),
      }),
    );
  });

  // =========================================================================
  // UT-08-010: Request a revision to a completed RTP
  // =========================================================================
  it('UT-08-010: Request a revision to a completed RTP', async () => {
    const rtpId = 'rtp-01';
    mockPrisma.starRtp.findUnique.mockResolvedValue({
      rtp_id: rtpId,
      status: StarRtpStatus.COMPLETED,
      audit_cycle: { lab_id: labId },
    });

    mockPrisma.starRtp.update.mockResolvedValue({
      rtp_id: rtpId,
      status: StarRtpStatus.OPEN,
      revision_remark: 'Please provide clearer inspection photos.',
    });

    const result = await service.requestRtpRevision(rtpId, mockSuperAdmin, {
      revision_remark: 'Please provide clearer inspection photos.',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.rtp?.status).toBe(StarRtpStatus.OPEN);
    expect(mockPrisma.starRtp.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rtp_id: rtpId },
        data: expect.objectContaining({
          status: StarRtpStatus.OPEN,
          revision_remark: 'Please provide clearer inspection photos.',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-011: Prevent audit stage progression when unverified RTPs exist
  // =========================================================================
  it('UT-08-011: Prevent audit stage progression when unverified RTPs exist', async () => {
    const cycle = {
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    };
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue(cycle);
    mockPrisma.starSafetyComplianceItem.count.mockResolvedValue(15);
    // Unverified RTP exists
    mockPrisma.starRtp.count.mockResolvedValue(1);

    mockPrisma.labAuditCycle.update.mockResolvedValue({
      ...cycle,
      is_sc_pass: false,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    });

    const result = await service.submitSafetyCompliance(mockLabAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      responses: Array.from({ length: 15 }, (_, i) => ({
        sc_item_id: `sc-${i + 1}`,
        is_violate: i === 0,
      })),
    });

    expect(result.is_sc_pass).toBe(false);
    expect(result.overview.cycle.current_stage).toBe(AuditStage.SAFETY_COMPLIANCE);
  });

  // =========================================================================
  // UT-08-012: Assign an eligible cross-faculty Lab Admin as auditor
  // =========================================================================
  it('UT-08-012: Assign an eligible cross-faculty Lab Admin as auditor', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      current_stage: AuditStage.VERIFICATION_AUDIT,
    });

    mockPrisma.starAudit.findUnique.mockImplementation(({ where }: any) => {
      if (where?.audit_cycle_id_stage?.stage === AuditStage.SELF_AUDIT) {
        return Promise.resolve({
          audit_id: 'audit-sa-01',
          stage: AuditStage.SELF_AUDIT,
          status: StarAuditStatus.SUBMITTED,
          responses: [],
        });
      }
      if (where?.audit_cycle_id_stage?.stage === AuditStage.VERIFICATION_AUDIT) {
        return Promise.resolve(null);
      }
      return Promise.resolve(null);
    });

    mockPrisma.starRtp.findMany.mockResolvedValue([]); // No unverified RTPs

    mockPrisma.user.findUnique.mockResolvedValue({
      user_id: 'auditor-alex',
      role: { role_name: 'LAB_ADMIN' },
      internal_user: {
        faculty_id: 'fac-engineering', // Different faculty from lab (fac-science)
        lab_admins: [],
      },
    });

    mockPrisma.starAudit.upsert = jest.fn().mockResolvedValue({
      audit_id: 'audit-va-01',
      stage: AuditStage.VERIFICATION_AUDIT,
      assigned_auditor_id: 'auditor-alex',
    });

    const result = await service.assignVerificationAuditor(mockSuperAdmin, labId, {
      auditor_user_id: 'auditor-alex',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.verification_audit?.assigned_auditor_id).toBe('auditor-alex');
  });

  // =========================================================================
  // UT-08-013: Reset in-progress verification draft when the assigned auditor is changed
  // =========================================================================
  it('UT-08-013: Reset in-progress verification draft when the assigned auditor is changed', async () => {
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
    });

    mockPrisma.starAudit.findUnique.mockImplementation(({ where }: any) => {
      if (where.audit_cycle_id_stage?.stage === AuditStage.SELF_AUDIT) {
        return Promise.resolve({ status: StarAuditStatus.SUBMITTED });
      }
      if (where.audit_cycle_id_stage?.stage === AuditStage.VERIFICATION_AUDIT) {
        return Promise.resolve({
          audit_id: 'audit-va-01',
          status: StarAuditStatus.IN_PROGRESS,
          assigned_auditor_id: 'auditor-alex',
          responses: [{ audit_response_id: 'resp-01', audit_evidence_url: null }],
        });
      }
      return Promise.resolve(null);
    });

    mockPrisma.starRtp.findMany.mockResolvedValue([]);

    // Unassign / Reset call
    const result = await service.assignVerificationAuditor(mockSuperAdmin, labId, {
      auditor_user_id: null,
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(mockPrisma.starAuditResponse.deleteMany).toHaveBeenCalledWith({
      where: { audit_id: 'audit-va-01' },
    });
    expect(mockPrisma.starElementScore.deleteMany).toHaveBeenCalledWith({
      where: { audit_id: 'audit-va-01' },
    });
  });

  // =========================================================================
  // UT-08-014: Save audit verification checklist responses as draft with partial responses
  // =========================================================================
  it('UT-08-014: Save audit verification checklist responses as draft with partial responses', async () => {
    mockPrisma.starAudit.findFirst.mockResolvedValue({ assigned_auditor_id: mockAuditor.user_id });
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
    });
    mockPrisma.starAudit.findUnique.mockImplementation(({ where }: any) => {
      if (where.audit_cycle_id_stage?.stage === AuditStage.SELF_AUDIT) {
        return Promise.resolve({ status: StarAuditStatus.SUBMITTED });
      }
      if (where.audit_cycle_id_stage?.stage === AuditStage.VERIFICATION_AUDIT) {
        return Promise.resolve({
          audit_id: 'audit-va-01',
          stage: AuditStage.VERIFICATION_AUDIT,
          status: StarAuditStatus.IN_PROGRESS,
          assigned_auditor_id: mockAuditor.user_id,
        });
      }
      return Promise.resolve(null);
    });

    mockPrisma.starRtp.count.mockResolvedValue(0);

    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [{ checklist_item_id: 'item-A1', audit_response: 'YES' as const }],
    };

    const result = await service.saveVerificationAuditDraft(mockAuditor, dto);

    expect(result).toBeDefined();
    expect(result.cycle).toBeDefined();
    expect(mockPrisma.starAuditResponse.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          checklist_item_id: 'item-A1',
          audit_response: 'YES',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-015: Prevent submission of an incomplete audit verification
  // =========================================================================
  it('UT-08-015: Prevent submission of an incomplete audit verification', async () => {
    mockPrisma.starAudit.findFirst.mockResolvedValue({ assigned_auditor_id: mockAuditor.user_id });
    jest.spyOn(service, 'saveVerificationAuditDraft').mockResolvedValue({ success: true } as any);
    jest.spyOn(service, 'getVerificationAuditOverview').mockResolvedValue({
      summary: {
        is_all_answered: false,
        unanswered_count: 143,
      },
    } as any);

    const dto = {
      lab_id: labId,
      cycle_year: 2026,
      responses: [{ checklist_item_id: 'item-A1', audit_response: 'YES' as const }],
    };

    await expect(service.submitVerificationAudit(mockAuditor, dto)).rejects.toThrow(BadRequestException);
    await expect(service.submitVerificationAudit(mockAuditor, dto)).rejects.toMatchObject({
      response: { code: 'star_verification_incomplete' },
    });
  });

  // =========================================================================
  // UT-08-016: Submit completed audit verification
  // =========================================================================
  it('UT-08-016: Submit completed audit verification', async () => {
    mockPrisma.starAudit.findFirst.mockResolvedValue({ assigned_auditor_id: mockAuditor.user_id });
    jest.spyOn(service, 'saveVerificationAuditDraft').mockResolvedValue({ success: true } as any);
    jest.spyOn(service, 'getVerificationAuditOverview').mockResolvedValue({
      summary: { is_all_answered: true, unanswered_count: 0 },
      cycle: { audit_cycle_id: 'cycle-01' },
      verification_audit: { audit_id: 'audit-va-01' },
    } as any);
    mockPrisma.starAudit.update.mockResolvedValue({
      audit_id: 'audit-va-01',
      status: StarAuditStatus.SUBMITTED,
    });
    mockPrisma.labAuditCycle.update.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      current_stage: AuditStage.COMMITTEE_DECISION,
    });

    const result = await service.submitVerificationAudit(mockAuditor, {
      lab_id: labId,
      cycle_year: 2026,
      responses: [],
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(mockPrisma.labAuditCycle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ current_stage: AuditStage.COMMITTEE_DECISION }),
      }),
    );
  });

  // =========================================================================
  // UT-08-017: Calculate the STAR rating from all 10 assessment elements
  // =========================================================================
  it('UT-08-017: Calculate the STAR rating from all 10 assessment elements', async () => {
    // 1. Verify Rating Tier conversion thresholds
    expect(service.calculateRatingTier(95)).toBe(6);
    expect(service.calculateRatingTier(85)).toBe(5);
    expect(service.calculateRatingTier(75)).toBe(4);
    expect(service.calculateRatingTier(65)).toBe(3);
    expect(service.calculateRatingTier(45)).toBe(2);
    expect(service.calculateRatingTier(20)).toBe(1);

    // 2. Verify Overall Contribution calculation across elements
    const mockElements = [
      { element_id: 'el-1', element_code: 'EL01', weightage: 0.1, checklist_items: Array(15).fill({}) },
      { element_id: 'el-2', element_code: 'EL02', weightage: 0.1, checklist_items: Array(15).fill({}) },
    ];
    mockPrisma.starChecklistElement.findMany.mockResolvedValue(mockElements);
    mockPrisma.starAuditResponse.findMany.mockResolvedValue([]);
    mockPrisma.starElementScore.findMany.mockResolvedValue([
      { contribution_rating: 0.5 },
      { contribution_rating: 0.5 },
    ]);

    const calculationResult = await service.recalculateSelfAuditScores('audit-01');

    expect(calculationResult).toBeDefined();
    expect(calculationResult.star_rating).toBe(1.0);
    expect(calculationResult.star_tier).toBe('1.00 ★');
  });

  // =========================================================================
  // UT-08-018: Request re-audit before committee decision is recorded
  // =========================================================================
  it('UT-08-018: Request re-audit before committee decision is recorded', async () => {
    const cycle = {
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_attempt: 1,
      current_stage: AuditStage.VERIFICATION_AUDIT,
      audits: [],
      completed_at: null,
    };
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue(cycle);
    mockPrisma.labAuditCycle.update.mockResolvedValue({
      ...cycle,
      current_attempt: 2,
      current_stage: AuditStage.SAFETY_COMPLIANCE,
    });

    const result = await service.requestReaudit(mockSuperAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      reaudit_reason: 'The audit was deemed incomplete due to insufficient evidence',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.new_attempt).toBe(2);
    expect(mockPrisma.starAuditHistory.create).toHaveBeenCalled();
    expect(mockPrisma.labAuditCycle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          current_stage: AuditStage.SAFETY_COMPLIANCE,
          current_attempt: 2,
          is_sc_pass: false,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-08-019: Record committee decision on final awarded star rating
  // =========================================================================
  it('UT-08-019: Record committee decision on final awarded star rating', async () => {
    const cycle = {
      audit_cycle_id: 'cycle-01',
      lab_id: labId,
      cycle_year: 2026,
      current_stage: AuditStage.COMMITTEE_DECISION,
      completed_at: null,
      committee_decision: null,
      audits: [
        {
          stage: AuditStage.VERIFICATION_AUDIT,
          status: StarAuditStatus.SUBMITTED,
          element_scores: [{ contribution_rating: 5.85 }],
        },
      ],
    };
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue(cycle);

    mockPrisma.starCommitteeDecision.create.mockResolvedValue({
      decision_id: 'dec-01',
      awarded_star: 5.85,
      valid_from: new Date('2026-10-15T00:00:00.000Z'),
      valid_until: new Date('2028-10-15T00:00:00.000Z'),
    });

    const result = await service.recordCommitteeDecision(mockSuperAdmin, {
      lab_id: labId,
      cycle_year: 2026,
      meeting_date: '2026-10-15',
      decision: CommitteeDecisionOutcome.AWARD_AS_PROPOSED,
      awarded_star: 5.85,
      meeting_minutes: 'minutes_meeting_oct2026.pdf',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);
    expect(result.decision.awarded_star).toBe(5.85);
    expect(mockPrisma.starCommitteeDecision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          decision: CommitteeDecisionOutcome.AWARD_AS_PROPOSED,
          awarded_star: 5.85,
          valid_until: expect.any(Date),
        }),
      }),
    );
    expect(mockPrisma.labAuditCycle.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ completed_at: expect.any(Date) }),
      }),
    );
  });

  // =========================================================================
  // UT-08-020: Monitor audit progress and restrict data access by user role
  // =========================================================================
  it('UT-08-020: Monitor audit progress and restrict data access by user role', async () => {
    // 1. Super Admin sees all laboratories
    mockPrisma.laboratory.findMany.mockResolvedValue([
      { lab_id: 'lab-1', lab_name: 'Microbiology' },
      { lab_id: 'lab-2', lab_name: 'Physics' },
    ]);

    const superAdminLabs = await service.getUserLabs(mockSuperAdmin, 2026);
    expect(superAdminLabs).toHaveLength(2);

    // 2. PTJ Admin sees only faculty labs
    mockPrisma.internalUser.findUnique.mockResolvedValue({
      user_id: mockPtjAdmin.user_id,
      faculty_id: 'fac-science',
    });
    mockPrisma.laboratory.findMany.mockResolvedValue([
      { lab_id: 'lab-1', lab_name: 'Microbiology', faculty_id: 'fac-science' },
    ]);

    const ptjLabs = await service.getUserLabs(mockPtjAdmin, 2026);
    expect(ptjLabs).toHaveLength(1);
    expect(mockPrisma.laboratory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { faculty_id: 'fac-science' },
      }),
    );

    // 3. Lab Admin sees only assigned lab
    mockPrisma.labAdmin.findMany.mockResolvedValue([{ lab_id: 'lab-1' }]);
    mockPrisma.laboratory.findMany.mockResolvedValue([
      { lab_id: 'lab-1', lab_name: 'Microbiology' },
    ]);

    const labAdminLabs = await service.getUserLabs(mockLabAdmin, 2026);
    expect(labAdminLabs).toHaveLength(1);
    expect(mockPrisma.laboratory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { lab_id: { in: ['lab-1'] } },
      }),
    );
  });

  // =========================================================================
  // UT-08-021: View audit attempts from the current and previous audit
  // =========================================================================
  it('UT-08-021: View audit attempts from the current and previous audit', async () => {
    // 1. getLabCycleHistory (past cycles)
    const currentYear = new Date().getFullYear();
    mockPrisma.labAuditCycle.findMany.mockResolvedValue([
      { cycle_year: currentYear, lab_id: labId, rtps: [] },
      {
        cycle_year: 2024,
        lab_id: labId,
        rtps: [],
        committee_decision: { awarded_star: 6.0 },
      },
    ]);

    const cycleHistory = await service.getLabCycleHistory(mockLabAdmin, labId);
    expect(cycleHistory).toBeDefined();
    expect(cycleHistory.past_cycles).toHaveLength(1);
    expect(cycleHistory.past_cycles[0]?.cycle_year).toBe(2024);

    // 2. getAuditHistory (snapshots from current cycle attempts)
    mockPrisma.labAuditCycle.findUnique.mockResolvedValue({
      audit_cycle_id: 'cycle-01',
      current_attempt: 2,
      history_snapshots: [
        {
          snapshot_id: 'snap-01',
          attempt: 1,
          reason: 'Insufficient evidence',
          self_audit_snapshot: {},
        },
      ],
    });

    const attemptHistory = await service.getAuditHistory(mockLabAdmin, labId, currentYear);
    expect(attemptHistory).toBeDefined();
    expect(attemptHistory.current_attempt).toBe(2);
    expect(attemptHistory.snapshots).toHaveLength(1);
    expect(attemptHistory.snapshots[0]?.attempt).toBe(1);
  });
});
