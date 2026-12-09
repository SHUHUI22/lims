import { Test, TestingModule } from '@nestjs/testing';
import { BreakdownService } from './breakdown.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BreakdownService - Module 5: Equipment Management Module (UT-05-017 - UT-05-019)', () => {
  let service: BreakdownService;
  let mockPrisma: any;

  const equipmentId = 'eq-nanodrop-01';

  beforeEach(async () => {
    mockPrisma = {
      breakdownRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BreakdownService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BreakdownService>(BreakdownService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-05-017: Record equipment breakdown history
  // =========================================================================
  it('UT-05-017: Record equipment breakdown history', async () => {
    const createdRecord = {
      breakdown_id: 'bd-001',
      equipment_id: equipmentId,
      date_reported: new Date('2026-09-12'),
      status: 'Pending',
      issue: 'Xenon flash lamp failed to illuminate during absorbance measurement.',
      action_taken: null,
      resolved_date: null,
    };

    mockPrisma.breakdownRecord.create.mockResolvedValue(createdRecord);

    const result = await service.createRecord(equipmentId, {
      date_reported: '2026-09-12',
      status: 'Pending',
      issue: 'Xenon flash lamp failed to illuminate during absorbance measurement.',
    });

    expect(result).toBeDefined();
    expect(result.breakdown_id).toBe('bd-001');
    expect(result.status).toBe('Pending');
    expect(result.issue).toContain('Xenon flash lamp failed to illuminate');
    expect(mockPrisma.breakdownRecord.create).toHaveBeenCalledWith({
      data: {
        equipment_id: equipmentId,
        date_reported: new Date('2026-09-12'),
        status: 'Pending',
        issue: 'Xenon flash lamp failed to illuminate during absorbance measurement.',
        action_taken: null,
        resolved_date: null,
      },
    });
  });

  // =========================================================================
  // UT-05-018: Edit an equipment breakdown record
  // =========================================================================
  it('UT-05-018: Edit an equipment breakdown record', async () => {
    const breakdownId = 'bd-001';
    const updatedRecord = {
      breakdown_id: breakdownId,
      equipment_id: equipmentId,
      date_reported: new Date('2026-09-12'),
      status: 'Resolved',
      issue: 'Xenon flash lamp failed to illuminate during absorbance measurement.',
      action_taken: 'Replaced flash lamp module and performed optical alignment.',
      resolved_date: new Date('2026-09-16'),
    };

    mockPrisma.breakdownRecord.update.mockResolvedValue(updatedRecord);

    const result = await service.updateRecord(equipmentId, breakdownId, {
      status: 'Resolved',
      action_taken: 'Replaced flash lamp module and performed optical alignment.',
      resolved_date: '2026-09-16',
    });

    expect(result).toBeDefined();
    expect(result.status).toBe('Resolved');
    expect(result.action_taken).toBe('Replaced flash lamp module and performed optical alignment.');
    expect(result.resolved_date).toBe('2026-09-16');
    expect(mockPrisma.breakdownRecord.update).toHaveBeenCalledWith({
      where: { breakdown_id: breakdownId, equipment_id: equipmentId },
      data: expect.objectContaining({
        status: 'Resolved',
        action_taken: 'Replaced flash lamp module and performed optical alignment.',
        resolved_date: new Date('2026-09-16'),
      }),
    });
  });

  // =========================================================================
  // UT-05-019: Delete an equipment breakdown record
  // =========================================================================
  it('UT-05-019: Delete an equipment breakdown record', async () => {
    const breakdownId = 'bd-001';

    const result = await service.deleteRecord(equipmentId, breakdownId);

    expect(result).toEqual({ success: true });
    expect(mockPrisma.breakdownRecord.delete).toHaveBeenCalledWith({
      where: { breakdown_id: breakdownId, equipment_id: equipmentId },
    });
  });
});
