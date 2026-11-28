import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';
import { BookingStatus } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('BookingCheckIn - Module 6: QR & Usage Tracking Module (UT-06-003 - UT-06-006)', () => {
  let service: BookingService;
  let mockPrisma: any;
  let mockNotification: any;
  let mockStorage: any;

  beforeEach(async () => {
    mockPrisma = {
      booking: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      equipmentUsageLog: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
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
  // UT-06-003: Check in via the QR code scan during an approved booking
  // =========================================================================
  it('UT-06-003: Check in via the QR code scan during an approved booking', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };
    const now = new Date();
    const startTime = new Date(now.getTime() - 10 * 60 * 1000);
    const endTime = new Date(now.getTime() + 50 * 60 * 1000);

    const approvedBooking = {
      booking_id: 'approved-booking-001',
      user_id: 'student-ali',
      equipment_id: 'eq-nanodrop-01',
      status: BookingStatus.APPROVED,
      start_time: startTime,
      end_time: endTime,
      equipment: {
        equipment_name: 'Nanodrop',
        qr_token: 'valid-qr-token-12345',
      },
      user: {
        full_name: 'Ali',
      },
    };

    mockPrisma.booking.findFirst.mockResolvedValue(approvedBooking);
    mockPrisma.equipmentUsageLog.findFirst.mockResolvedValue(null);
    mockPrisma.equipmentUsageLog.create.mockResolvedValue({
      log_id: 'log-001',
      equipment_id: 'eq-nanodrop-01',
      booking_ref: 'approved-booking-001',
      user_name: 'Ali',
      date: startTime,
      duration: '1.0 hours',
      actual_check_in_at: now,
    });

    const result = await service.checkIn(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345');

    expect(result).toBeDefined();
    expect(result.code).toBe('check_in_success');
    expect(result.log.user_name).toBe('Ali');
    expect(result.booking.booking_id).toBe('approved-booking-001');
    expect(mockPrisma.equipmentUsageLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          equipment_id: 'eq-nanodrop-01',
          booking_ref: 'approved-booking-001',
          user_name: 'Ali',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-06-004: Prevent check-in when the user has no active booking
  // =========================================================================
  it('UT-06-004: Prevent check-in when the user has no active booking', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };

    mockPrisma.booking.findFirst.mockResolvedValue(null);

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345'),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345'),
    ).rejects.toMatchObject({
      response: { code: 'no_active_booking' },
    });

    expect(mockPrisma.equipmentUsageLog.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-06-005: Reject an outdated or invalid equipment QR code
  // =========================================================================
  it('UT-06-005: Reject an outdated or invalid equipment QR code', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };
    const now = new Date();

    const approvedBooking = {
      booking_id: 'approved-booking-001',
      user_id: 'student-ali',
      equipment_id: 'eq-nanodrop-01',
      status: BookingStatus.APPROVED,
      start_time: new Date(now.getTime() - 10 * 60 * 1000),
      end_time: new Date(now.getTime() + 50 * 60 * 1000),
      equipment: {
        equipment_name: 'Nanodrop',
        qr_token: 'new-valid-qr-token-67890',
      },
      user: {
        full_name: 'Ali',
      },
    };

    mockPrisma.booking.findFirst.mockResolvedValue(approvedBooking);

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'outdated-qr-token-12345'),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'outdated-qr-token-12345'),
    ).rejects.toMatchObject({
      response: { code: 'invalid_qr_code' },
    });

    expect(mockPrisma.equipmentUsageLog.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-06-006: Prevent a second check-in for the same booking
  // =========================================================================
  it('UT-06-006: Prevent a second check-in for the same booking', async () => {
    const studentUser = { user_id: 'student-ali', full_name: 'Ali' };
    const now = new Date();

    const approvedBooking = {
      booking_id: 'approved-booking-001',
      user_id: 'student-ali',
      equipment_id: 'eq-nanodrop-01',
      status: BookingStatus.APPROVED,
      start_time: new Date(now.getTime() - 10 * 60 * 1000),
      end_time: new Date(now.getTime() + 50 * 60 * 1000),
      equipment: {
        equipment_name: 'Nanodrop',
        qr_token: 'valid-qr-token-12345',
      },
      user: {
        full_name: 'Ali',
      },
    };

    mockPrisma.booking.findFirst.mockResolvedValue(approvedBooking);
    mockPrisma.equipmentUsageLog.findFirst.mockResolvedValue({
      log_id: 'log-001',
      equipment_id: 'eq-nanodrop-01',
      booking_ref: 'approved-booking-001',
      user_name: 'Ali',
    });

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345'),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.checkIn(studentUser, 'eq-nanodrop-01', 'valid-qr-token-12345'),
    ).rejects.toMatchObject({
      response: { code: 'already_checked_in' },
    });

    expect(mockPrisma.equipmentUsageLog.create).not.toHaveBeenCalled();
  });
});
