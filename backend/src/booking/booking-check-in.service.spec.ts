import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';
import { BookingStatus } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('BookingCheckIn - Module 6: QR & Usage Tracking Module (UT-06-003 - UT-06-004)', () => {
  let service: BookingService;
  let mockPrisma: any;
  let mockNotification: any;
  let mockStorage: any;

  beforeEach(async () => {
    mockPrisma = {
      equipment: {
        findUnique: jest.fn(),
      },
      booking: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      equipmentUsageLog: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };

    mockNotification = {
      createNotification: jest.fn().mockResolvedValue({}),
      dispatchNotification: jest.fn().mockResolvedValue({}),
    };

    mockStorage = {
      uploadFile: jest.fn(),
      deleteFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotification },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<BookingService>(BookingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-06-003: Validate a valid equipment QR code
  // =========================================================================
  it('UT-06-003: Validate a valid equipment QR code', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };
    const now = new Date();

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      qr_token: 'valid-qr-token-12345',
      lab: { lab_name: 'INFRA Microbiology', location: 'Level 2' },
    });

    mockPrisma.booking.findFirst.mockResolvedValue({
      booking_id: 'approved-booking-001',
      user_id: 'student-ali',
      equipment_id: 'eq-nanodrop-01',
      status: BookingStatus.APPROVED,
      start_time: new Date(now.getTime() - 10 * 60 * 1000),
      end_time: new Date(now.getTime() + 50 * 60 * 1000),
    });

    mockPrisma.equipmentUsageLog.findFirst.mockResolvedValue(null);

    const result = await service.getCheckInStatus(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345');

    expect(result).toBeDefined();
    expect(result.status).toBe('VALID_BOOKING');
    expect(result.equipment.equipment_name).toBe('Nanodrop');
    expect(mockPrisma.equipment.findUnique).toHaveBeenCalledWith({
      where: { equipment_id: 'eq-nanodrop-01' },
      include: { lab: true },
    });
  });

  // =========================================================================
  // UT-06-004: Reject an outdated or invalid equipment QR code
  // =========================================================================
  it('UT-06-004: Reject an outdated or invalid equipment QR code', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      qr_token: 'valid-qr-token-12345',
      lab: { lab_name: 'INFRA Microbiology', location: 'Level 2' },
    });

    await expect(
      service.getCheckInStatus(studentUser, 'eq-nanodrop-01', 'outdated-qr-token-99999'),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.getCheckInStatus(studentUser, 'eq-nanodrop-01', 'outdated-qr-token-99999'),
    ).rejects.toMatchObject({
      response: { code: 'invalid_qr_code' },
    });
  });
});
