import { Test, TestingModule } from '@nestjs/testing';
import { BlockedScheduleService } from './blocked-schedule.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BlockedScheduleService - Module 5: Equipment Management Module (UT-05-007 - UT-05-009)', () => {
  let service: BlockedScheduleService;
  let mockPrisma: any;

  const equipmentId = 'eq-nanodrop-01';

  beforeEach(async () => {
    mockPrisma = {
      equipment: {
        findUnique: jest.fn().mockResolvedValue({
          equipment_id: equipmentId,
          lab: { lab_admins: [{ user_id: 'admin-user-01' }] },
        }),
      },
      blockedSchedule: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BlockedScheduleService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BlockedScheduleService>(BlockedScheduleService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-05-007: Manage equipment availability by blocking time slots
  // =========================================================================
  it('UT-05-007: Manage equipment availability by blocking time slots', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);
    const dateStr = futureDate.toISOString().split('T')[0];

    const startTime = new Date(`${dateStr}T09:00:00.000Z`);
    const endTime = new Date(`${dateStr}T13:00:00.000Z`);

    const createdBlock = {
      block_id: 'block-001',
      equipment_id: equipmentId,
      start_time: startTime,
      end_time: endTime,
      reason: 'Scheduled lab sensor diagnostic check',
    };

    mockPrisma.blockedSchedule.create.mockResolvedValue(createdBlock);

    const result = await service.createBlockedSchedule(equipmentId, {
      start_time: startTime.toISOString(),
      end_time: endTime.toISOString(),
      reason: 'Scheduled lab sensor diagnostic check',
    });

    expect(result).toBeDefined();
    expect(result.block_id).toBe('block-001');
    expect(result.reason).toBe('Scheduled lab sensor diagnostic check');
    expect(mockPrisma.blockedSchedule.create).toHaveBeenCalledWith({
      data: {
        equipment_id: equipmentId,
        start_time: startTime,
        end_time: endTime,
        reason: 'Scheduled lab sensor diagnostic check',
      },
    });
  });

  // =========================================================================
  // UT-05-008: Edit an upcoming blocked schedule
  // =========================================================================
  it('UT-05-008: Edit an upcoming blocked schedule', async () => {
    const blockId = 'block-001';
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);
    const dateStr = futureDate.toISOString().split('T')[0];

    const initialStartTime = new Date(`${dateStr}T09:00:00.000Z`);
    const initialEndTime = new Date(`${dateStr}T13:00:00.000Z`);
    const newEndTime = new Date(`${dateStr}T14:00:00.000Z`);

    const existingBlock = {
      block_id: blockId,
      equipment_id: equipmentId,
      start_time: initialStartTime,
      end_time: initialEndTime,
      reason: 'Scheduled lab sensor diagnostic check',
    };

    const updatedBlock = {
      ...existingBlock,
      end_time: newEndTime,
    };

    mockPrisma.blockedSchedule.findUnique.mockResolvedValue(existingBlock);
    mockPrisma.blockedSchedule.update.mockResolvedValue(updatedBlock);

    const result = await service.updateBlockedSchedule(equipmentId, blockId, {
      end_time: newEndTime.toISOString(),
    });

    expect(result).toBeDefined();
    expect(result.end_time).toEqual(newEndTime);
    expect(mockPrisma.blockedSchedule.update).toHaveBeenCalledWith({
      where: { block_id: blockId },
      data: {
        start_time: initialStartTime,
        end_time: newEndTime,
        reason: 'Scheduled lab sensor diagnostic check',
      },
    });
  });

  // =========================================================================
  // UT-05-009: Delete an upcoming blocked schedule
  // =========================================================================
  it('UT-05-009: Delete an upcoming blocked schedule', async () => {
    const blockId = 'block-001';
    const existingBlock = {
      block_id: blockId,
      equipment_id: equipmentId,
      start_time: new Date(),
      end_time: new Date(),
    };

    mockPrisma.blockedSchedule.findUnique.mockResolvedValue(existingBlock);

    const result = await service.deleteBlockedSchedule(equipmentId, blockId);

    expect(result).toEqual({ success: true });
    expect(mockPrisma.blockedSchedule.findUnique).toHaveBeenCalledWith({
      where: { block_id: blockId, equipment_id: equipmentId },
    });
    expect(mockPrisma.blockedSchedule.delete).toHaveBeenCalledWith({
      where: { block_id: blockId },
    });
  });
});
