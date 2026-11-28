import { Test, TestingModule } from '@nestjs/testing';
import { UsageLogsService } from './usage-logs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('UsageLogsService - Module 6: QR & Usage Tracking Module (UT-06-007)', () => {
  let service: UsageLogsService;
  let mockPrisma: any;

  const equipmentId = 'eq-nanodrop-01';

  beforeEach(async () => {
    mockPrisma = {
      equipmentUsageLog: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsageLogsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsageLogsService>(UsageLogsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have UsageLogsService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-06-007: View equipment usage logs
  // =========================================================================
  it('UT-06-007: View equipment usage logs', async () => {
    const mockLogs = [
      {
        log_id: 'log-001',
        equipment_id: equipmentId,
        booking_ref: 'approved-booking-001',
        user_name: 'Ali',
        date: new Date('2026-09-12T10:00:00Z'),
        duration: '1.0 hours',
        actual_check_in_at: new Date('2026-09-12T10:02:00Z'),
      },
      {
        log_id: 'log-002',
        equipment_id: equipmentId,
        booking_ref: 'approved-booking-002',
        user_name: 'Siti',
        date: new Date('2026-09-11T14:00:00Z'),
        duration: '2.0 hours',
        actual_check_in_at: new Date('2026-09-11T14:01:00Z'),
      },
    ];

    mockPrisma.equipmentUsageLog.findMany.mockResolvedValue(mockLogs);

    const logs = await service.getLogs(equipmentId);

    expect(logs).toBeDefined();
    expect(logs).toHaveLength(2);
    expect(logs[0]?.user_name).toBe('Ali');
    expect(logs[0]?.duration).toBe('1.0 hours');
    expect(logs[1]?.user_name).toBe('Siti');
    expect(mockPrisma.equipmentUsageLog.findMany).toHaveBeenCalledWith({
      where: { equipment_id: equipmentId },
      orderBy: { date: 'desc' },
    });
  });
});
