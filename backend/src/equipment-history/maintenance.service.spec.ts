import { Test, TestingModule } from '@nestjs/testing';
import { MaintenanceService } from './maintenance.service';
import { PrismaService } from '../prisma/prisma.service';

describe('MaintenanceService - Module 5: Equipment Management Module (UT-05-010 - UT-05-012)', () => {
  let service: MaintenanceService;
  let mockPrisma: any;

  const equipmentId = 'eq-nanodrop-01';

  beforeEach(async () => {
    mockPrisma = {
      maintenanceRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MaintenanceService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<MaintenanceService>(MaintenanceService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-05-010: Record equipment maintenance history
  // =========================================================================
  it('UT-05-010: Record equipment maintenance history', async () => {
    const createdRecord = {
      maintenance_id: 'maint-001',
      equipment_id: equipmentId,
      date: new Date('2026-11-30'),
      type: 'Preventive',
      performed_by: 'Thermo Fisher Field Service',
      status: 'Scheduled',
      description: 'Cleaned optical sample pedestals, replaced internal buffer battery, and ran diagnostic self-test.',
    };

    mockPrisma.maintenanceRecord.create.mockResolvedValue(createdRecord);

    const result = await service.createRecord(equipmentId, {
      date: '2026-11-30',
      type: 'Preventive',
      performed_by: 'Thermo Fisher Field Service',
      status: 'Scheduled',
      description: 'Cleaned optical sample pedestals, replaced internal buffer battery, and ran diagnostic self-test.',
    });

    expect(result).toBeDefined();
    expect(result.maintenance_id).toBe('maint-001');
    expect(result.type).toBe('Preventive');
    expect(result.status).toBe('Scheduled');
    expect(mockPrisma.maintenanceRecord.create).toHaveBeenCalledWith({
      data: {
        equipment_id: equipmentId,
        date: new Date('2026-11-30'),
        type: 'Preventive',
        performed_by: 'Thermo Fisher Field Service',
        status: 'Scheduled',
        description: 'Cleaned optical sample pedestals, replaced internal buffer battery, and ran diagnostic self-test.',
      },
    });
  });

  // =========================================================================
  // UT-05-011: Edit an equipment maintenance record
  // =========================================================================
  it('UT-05-011: Edit an equipment maintenance record', async () => {
    const maintenanceId = 'maint-001';
    const updatedRecord = {
      maintenance_id: maintenanceId,
      equipment_id: equipmentId,
      date: new Date('2026-11-30'),
      type: 'Preventive',
      performed_by: 'Thermo Fisher Field Service',
      status: 'Completed', // Status updated to Completed
      description: 'Cleaned optical sample pedestals, replaced internal buffer battery, and ran diagnostic self-test.',
    };

    mockPrisma.maintenanceRecord.update.mockResolvedValue(updatedRecord);

    const result = await service.updateRecord(equipmentId, maintenanceId, {
      status: 'Completed',
    });

    expect(result).toBeDefined();
    expect(result.status).toBe('Completed');
    expect(mockPrisma.maintenanceRecord.update).toHaveBeenCalledWith({
      where: { maintenance_id: maintenanceId, equipment_id: equipmentId },
      data: expect.objectContaining({
        status: 'Completed',
      }),
    });
  });

  // =========================================================================
  // UT-05-012: Delete an equipment maintenance record
  // =========================================================================
  it('UT-05-012: Delete an equipment maintenance record', async () => {
    const maintenanceId = 'maint-001';

    const result = await service.deleteRecord(equipmentId, maintenanceId);

    expect(result).toEqual({ success: true });
    expect(mockPrisma.maintenanceRecord.delete).toHaveBeenCalledWith({
      where: { maintenance_id: maintenanceId, equipment_id: equipmentId },
    });
  });
});
