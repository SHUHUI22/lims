import { Test, TestingModule } from '@nestjs/testing';
import { BookingService } from './booking.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';
import { BookingStatus, BookingMethod, Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('BookingService - Module 3: Booking Management Module', () => {
  let service: BookingService;
  let mockPrisma: any;
  let mockNotification: any;
  let mockStorage: any;

  beforeEach(async () => {
    mockPrisma = {
      booking: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      equipment: {
        findUnique: jest.fn(),
      },
      equipmentProcessingSlot: {
        findUnique: jest.fn(),
      },
      blockedSchedule: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      creditApplication: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      creditBalance: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
      creditTransaction: {
        create: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn().mockResolvedValue(null),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      equipmentUsageLog: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ full_name: 'Test Student' }),
      },
      labAdmin: {
        findMany: jest.fn().mockResolvedValue([{ user_id: 'admin-01' }]),
        findFirst: jest.fn().mockResolvedValue({ user_id: 'admin-01' }),
      },
    };

    mockNotification = {
      createNotification: jest.fn().mockResolvedValue({}),
      createBookingNotification: jest.fn().mockResolvedValue({}),
      createResultNotification: jest.fn().mockResolvedValue({}),
      dispatchNotification: jest.fn().mockResolvedValue({}),
    };

    mockStorage = {
      uploadFile: jest.fn().mockResolvedValue('/uploads/bookings/proofs/receipt.pdf'),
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

  it('should have BookingService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-03-001: View availability for selected equipment and dates
  // =========================================================================
  it('UT-03-001: View availability for selected equipment and dates', async () => {
    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      equipment_name: 'Nanodrop',
      charging_type: 'TIME',
      processing_slots: [],
    });

    mockPrisma.booking.findMany.mockResolvedValue([
      {
        date: new Date('2026-11-24'),
        start_time: new Date('2026-11-24T08:00:00Z'),
        end_time: new Date('2026-11-24T10:00:00Z'),
        status: BookingStatus.APPROVED,
        num_samples: null,
        processing_slot_id: null,
      },
    ]);

    mockPrisma.blockedSchedule.findMany.mockResolvedValue([]);

    const availability = await service.getEquipmentAvailability(
      'nanodrop-01',
      '2026-11-23',
      '2026-11-27',
    );

    expect(mockPrisma.equipment.findUnique).toHaveBeenCalledWith({
      where: { equipment_id: 'nanodrop-01' },
      include: { processing_slots: true },
    });
    expect(availability.charging_type).toBe('TIME');
    expect(availability.bookings).toHaveLength(1);
  });

  // =========================================================================
  // UT-03-002: Book a time-based equipment for an available period using credit
  // =========================================================================
  it('UT-03-002: Book a time-based equipment for an available period using credit balance', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(9, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      equipment_name: 'Nanodrop',
      charging_type: 'TIME',
      rate_per_hour_internal: new Prisma.Decimal(40),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });

    // Slot is free
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    // Has sufficient credits
    jest.spyOn(service as any, 'getUserRemainingCredit').mockResolvedValue(100);

    mockPrisma.booking.create.mockResolvedValue({
      booking_id: 'bk-002',
      status: BookingStatus.PENDING,
      cost: new Prisma.Decimal(40),
      equipment_id: 'nanodrop-01',
    });

    const result = await service.createBooking(studentUser, {
      equipment_id: 'nanodrop-01',
      date: futureDate.toISOString(),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      project_title: 'Protein Quantification',
      supervisor: 'supervisor@um.edu.my',
      booking_method: BookingMethod.CREDIT,
    });

    expect(result.code).toBe('booking_submitted');
    expect(result.booking.status).toBe(BookingStatus.PENDING);
    expect(mockPrisma.booking.create).toHaveBeenCalled();
  });

  // =========================================================================
  // UT-03-003: Attempt to book a time that overlaps an existing booking
  // =========================================================================
  it('UT-03-003: Attempt to book a time that overlaps an existing booking', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(9, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
      rate_per_hour_internal: new Prisma.Decimal(40),
    });

    // Slot already taken by another booking
    mockPrisma.booking.findFirst.mockResolvedValue({
      booking_id: 'existing-conflict-booking',
    });

    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'time_slot_taken' },
    });
  });

  // =========================================================================
  // UT-03-004: Attempt to book a time in the past
  // =========================================================================
  it('UT-03-004: Attempt to book a time in the past', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const pastDate = new Date('2025-01-01T08:00:00Z');
    const pastEndDate = new Date('2025-01-01T09:00:00Z');

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
    });

    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'nanodrop-01',
        date: pastDate.toISOString(),
        start_time: pastDate.toISOString(),
        end_time: pastEndDate.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'booking_time_in_past' },
    });
  });

  // =========================================================================
  // UT-03-005: Exceed the maximum booking duration for time-based equipment
  // =========================================================================
  it('UT-03-005: Exceed the maximum booking duration for time-based equipment', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(13, 0, 0, 0); // 5 hours requested

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
      max_hours_per_booking: 2, // Maximum allowed is 2 hours
      rate_per_hour_internal: new Prisma.Decimal(40),
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'max_duration_exceeded' },
    });
  });

  // =========================================================================
  // UT-03-006: Request more samples than the selected slot can accept
  // =========================================================================
  it('UT-03-006: Request more samples than the selected slot can accept for sample-based equipment', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(9, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(11, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'autoclave-01',
      equipment_name: 'Autoclave',
      charging_type: 'SAMPLE',
    });

    mockPrisma.equipmentProcessingSlot.findUnique.mockResolvedValue({
      slot_id: 'slot-01',
      equipment_id: 'autoclave-01',
      max_sample_capacity: 10, // Capacity is 10
      start_time: '09:00',
      end_time: '11:00',
    });

    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'autoclave-01',
        processing_slot_id: 'slot-01',
        num_samples: '15' as any, // 15 exceeds 10
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Sample Sterilization',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'max_samples_exceeded' },
    });
  });

  // =========================================================================
  // UT-03-007: Calculate total booking cost based on equipment charging type and user role
  // =========================================================================
  it('UT-03-007: Calculate total booking cost based on equipment charging type and user role', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    // 1. Time-based Equipment: Nanodrop (11:00 AM - 12:00 PM -> 1 hour @ RM 40/hr internal)
    const timeStart = new Date(futureDate);
    timeStart.setHours(11, 0, 0, 0);
    const timeEnd = new Date(futureDate);
    timeEnd.setHours(12, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValueOnce({
      equipment_id: 'nanodrop-01',
      equipment_name: 'Nanodrop',
      charging_type: 'TIME',
      rate_per_hour_internal: new Prisma.Decimal(40),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });
    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);
    jest.spyOn(service as any, 'getUserRemainingCredit').mockResolvedValue(100);

    mockPrisma.booking.create.mockImplementationOnce((args: any) => ({
      booking_id: 'bk-time-001',
      status: BookingStatus.PENDING,
      cost: args.data.cost,
    }));

    const timeResult = await service.createBooking(studentUser, {
      equipment_id: 'nanodrop-01',
      date: futureDate.toISOString(),
      start_time: timeStart.toISOString(),
      end_time: timeEnd.toISOString(),
      project_title: 'Protein Quantification',
      supervisor: 'supervisor@um.edu.my',
      booking_method: BookingMethod.CREDIT,
    });

    expect(timeResult.code).toBe('booking_submitted');
    expect(timeResult.booking.cost).toEqual(new Prisma.Decimal(40));
    expect(mockPrisma.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cost: new Prisma.Decimal(40),
        }),
      }),
    );

    // 2. Sample-based Equipment: Autoclave (11:00 AM - 12:00 PM, 2 samples @ RM 15/sample internal -> RM 30)
    const sampleStart = new Date(futureDate);
    sampleStart.setHours(11, 0, 0, 0);
    const sampleEnd = new Date(futureDate);
    sampleEnd.setHours(12, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValueOnce({
      equipment_id: 'autoclave-01',
      equipment_name: 'Autoclave',
      charging_type: 'SAMPLE',
      avg_duration_per_sample: new Prisma.Decimal(0.5),
      rate_per_sample_internal: new Prisma.Decimal(15),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });
    mockPrisma.equipmentProcessingSlot.findUnique.mockResolvedValueOnce({
      slot_id: 'slot-01',
      equipment_id: 'autoclave-01',
      max_sample_capacity: 10,
      start_time: '11:00',
      end_time: '12:00',
    });

    mockPrisma.booking.create.mockImplementationOnce((args: any) => ({
      booking_id: 'bk-sample-001',
      status: BookingStatus.PENDING,
      cost: args.data.cost,
    }));

    const sampleResult = await service.createBooking(studentUser, {
      equipment_id: 'autoclave-01',
      processing_slot_id: 'slot-01',
      num_samples: '2' as any,
      date: futureDate.toISOString(),
      start_time: sampleStart.toISOString(),
      end_time: sampleEnd.toISOString(),
      project_title: 'Sample Sterilization',
      supervisor: 'supervisor@um.edu.my',
      booking_method: BookingMethod.CREDIT,
    });

    expect(sampleResult.code).toBe('booking_submitted');
    expect(sampleResult.booking.cost).toEqual(new Prisma.Decimal(30));
    expect(mockPrisma.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cost: new Prisma.Decimal(30),
        }),
      }),
    );

    // 3. External User: Nanodrop (11:00 AM - 12:00 PM -> 1 hour @ RM 80/hr external rate)
    const extUser = { user_id: 'ext-user-01', role: 'EXTERNAL_USER' };

    mockPrisma.equipment.findUnique.mockResolvedValueOnce({
      equipment_id: 'nanodrop-01',
      equipment_name: 'Nanodrop',
      charging_type: 'TIME',
      rate_per_hour_external: new Prisma.Decimal(80),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });

    mockPrisma.booking.create.mockImplementationOnce((args: any) => ({
      booking_id: 'bk-ext-cost-001',
      status: BookingStatus.PENDING,
      cost: args.data.cost,
    }));

    const extResult = await service.createBooking(
      extUser,
      {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: timeStart.toISOString(),
        end_time: timeEnd.toISOString(),
        project_title: 'External Analysis',
        booking_method: BookingMethod.PAYMENT_PROOF,
      },
      { payment_proof: [{ filename: 'receipt.pdf', originalname: 'receipt.pdf' }] },
    );

    expect(extResult.code).toBe('booking_submitted');
    expect(extResult.booking.cost).toEqual(new Prisma.Decimal(80));
    expect(mockPrisma.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cost: new Prisma.Decimal(80),
        }),
      }),
    );
  });

  // =========================================================================
  // UT-03-008: Verify that external users can only make booking by uploading payment proof
  // =========================================================================
  it('UT-03-008: Verify that external users can only make booking by uploading payment proof', async () => {
    const extUser = { user_id: 'ext-user-01', role: 'EXTERNAL_USER' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(9, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
      rate_per_hour_external: new Prisma.Decimal(80),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    // 1. Rejects if external user selects CREDIT
    await expect(
      service.createBooking(extUser, {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'external_payment_proof_only' },
    });

    // 2. Accepts when uploading payment proof file
    mockPrisma.booking.create.mockResolvedValue({
      booking_id: 'bk-ext-007',
      status: BookingStatus.PENDING,
      booking_method: BookingMethod.PAYMENT_PROOF,
    });

    const successResult = await service.createBooking(
      extUser,
      {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        booking_method: BookingMethod.PAYMENT_PROOF,
      },
      { payment_proof: [{ filename: 'receipt.pdf', originalname: 'receipt.pdf' }] },
    );

    expect(successResult.code).toBe('booking_submitted');
    expect(successResult.booking.status).toBe(BookingStatus.PENDING);
  });

  // =========================================================================
  // UT-03-009: Verify that student or staff users are required to upload payment proof when credit is insufficient
  // =========================================================================
  it('UT-03-009: Verify that student or staff users are required to upload payment proof when credit balance is insufficient', async () => {
    const studentUser = { user_id: 'student-low-credit', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(9, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
      rate_per_hour_internal: new Prisma.Decimal(40),
      lab_id: 'lab-01',
      lab: { lab_name: 'Molecular Lab' },
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    // Insufficient credit (RM 0 available, cost RM 40)
    jest.spyOn(service as any, 'getUserRemainingCredit').mockResolvedValue(0);

    // 1. Credit booking rejected
    await expect(
      service.createBooking(studentUser, {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      }),
    ).rejects.toMatchObject({
      response: { code: 'insufficient_credits' },
    });

    // 2. User switches to Payment Proof and succeeds
    mockPrisma.booking.create.mockResolvedValue({
      booking_id: 'bk-stu-proof-008',
      status: BookingStatus.PENDING,
      booking_method: BookingMethod.PAYMENT_PROOF,
    });

    const proofResult = await service.createBooking(
      studentUser,
      {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.PAYMENT_PROOF,
      },
      { payment_proof: [{ filename: 'receipt.pdf', originalname: 'receipt.pdf' }] },
    );

    expect(proofResult.code).toBe('booking_submitted');
    expect(proofResult.booking.status).toBe(BookingStatus.PENDING);
  });

  // =========================================================================
  // UT-03-010: Submit a booking without uploading the required payment proof
  // =========================================================================
  it('UT-03-010: Submit a booking without uploading the required payment proof', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const start = new Date(futureDate);
    start.setHours(8, 0, 0, 0);
    const end = new Date(futureDate);
    end.setHours(9, 0, 0, 0);

    mockPrisma.equipment.findUnique.mockResolvedValue({
      equipment_id: 'nanodrop-01',
      charging_type: 'TIME',
      rate_per_hour_internal: new Prisma.Decimal(40),
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    // Booking method is PAYMENT_PROOF but no file provided
    await expect(
      service.createBooking(
        studentUser,
        {
          equipment_id: 'nanodrop-01',
          date: futureDate.toISOString(),
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          project_title: 'Protein Quantification',
          supervisor: 'supervisor@um.edu.my',
          booking_method: BookingMethod.PAYMENT_PROOF,
        },
        undefined, // Empty file upload
      ),
    ).rejects.toMatchObject({
      response: { code: 'payment_proof_required' },
    });
  });

  // =========================================================================
  // UT-03-011: Modify a rejected booking
  // =========================================================================
  it('UT-03-011: Modify a rejected booking', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 3);

    const newStart = new Date(futureDate);
    newStart.setHours(10, 0, 0, 0);
    const newEnd = new Date(futureDate);
    newEnd.setHours(11, 0, 0, 0);

    mockPrisma.booking.findUnique.mockResolvedValue({
      booking_id: 'example-rejected-booking-id',
      user_id: 'student-01',
      status: BookingStatus.REJECTED,
      start_time: futureDate,
      equipment: {
        equipment_id: 'nanodrop-01',
        charging_type: 'TIME',
        rate_per_hour_internal: new Prisma.Decimal(40),
        lab_id: 'lab-01',
        lab: { lab_name: 'Molecular Lab' },
      },
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null); // New slot free
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);
    jest.spyOn(service as any, 'getUserRemainingCredit').mockResolvedValue(100);

    mockPrisma.booking.update.mockResolvedValue({
      booking_id: 'example-rejected-booking-id',
      status: BookingStatus.PENDING,
      rejected_at: null,
      remark: null,
    });

    const result = await service.modifyBooking(
      studentUser,
      'example-rejected-booking-id',
      {
        equipment_id: 'nanodrop-01',
        date: futureDate.toISOString(),
        start_time: newStart.toISOString(),
        end_time: newEnd.toISOString(),
        project_title: 'Protein Quantification',
        supervisor: 'supervisor@um.edu.my',
        booking_method: BookingMethod.CREDIT,
      },
    );

    expect(result.code).toBe('booking_updated');
    expect(result.booking.status).toBe(BookingStatus.PENDING);
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: BookingStatus.PENDING,
          remark: null,
          rejected_at: null,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-03-012: Cancel an approved booking within the allowed period
  // =========================================================================
  it('UT-03-012: Cancel an approved booking within the allowed period', async () => {
    const studentUser = { user_id: 'student-01', role: 'UG_STUDENT' };
    const futureScheduledDate = new Date();
    futureScheduledDate.setDate(futureScheduledDate.getDate() + 5); // 5 days in future (> 3 days)

    mockPrisma.booking.findUnique.mockResolvedValue({
      booking_id: 'example-approved-booking-id',
      user_id: 'student-01',
      status: BookingStatus.APPROVED,
      start_time: futureScheduledDate,
      booking_method: BookingMethod.CREDIT,
      equipment: {
        lab_id: 'lab-01',
        equipment_name: 'Nanodrop',
        lab: { lab_name: 'Molecular Lab' },
      },
    });

    mockPrisma.booking.update.mockResolvedValue({
      booking_id: 'example-approved-booking-id',
      status: BookingStatus.CANCELLED,
    });

    const result = await service.cancelBooking(studentUser, 'example-approved-booking-id');

    expect(result.code).toBe('booking_cancelled');
    expect(result.booking.status).toBe(BookingStatus.CANCELLED);
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { booking_id: 'example-approved-booking-id' },
        data: expect.objectContaining({
          status: BookingStatus.CANCELLED,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-03-013: Approve a pending booking
  // =========================================================================
  it('UT-03-013: Approve a pending booking', async () => {
    const adminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };

    mockPrisma.booking.findUnique.mockResolvedValue({
      booking_id: 'example-pending-booking1-id',
      status: BookingStatus.PENDING,
      user_id: 'student-01',
      booking_method: BookingMethod.PAYMENT_PROOF,
      cost: new Prisma.Decimal(40),
      equipment_id: 'nanodrop-01',
      start_time: new Date(),
      end_time: new Date(),
      equipment: { lab_id: 'lab-01', equipment_name: 'Nanodrop' },
    });

    mockPrisma.booking.findFirst.mockResolvedValue(null);
    mockPrisma.blockedSchedule.findFirst.mockResolvedValue(null);

    mockPrisma.booking.update.mockResolvedValue({
      booking_id: 'example-pending-booking1-id',
      status: BookingStatus.APPROVED,
    });

    const result = await service.decideBooking(adminUser, 'example-pending-booking1-id', 'APPROVE');

    expect(result.code).toBe('booking_approved');
    expect(result.booking.status).toBe(BookingStatus.APPROVED);
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: BookingStatus.APPROVED,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-03-014: Reject a pending booking
  // =========================================================================
  it('UT-03-014: Reject a pending booking', async () => {
    const adminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };
    const rejectionReason = 'Please change to a different time slot due to unexpected circumstances.';

    mockPrisma.booking.findUnique.mockResolvedValue({
      booking_id: 'example-pending-booking2-id',
      status: BookingStatus.PENDING,
      user_id: 'student-01',
      booking_method: BookingMethod.PAYMENT_PROOF,
      equipment: { lab_id: 'lab-01', equipment_name: 'Nanodrop' },
    });

    mockPrisma.booking.update.mockResolvedValue({
      booking_id: 'example-pending-booking2-id',
      status: BookingStatus.REJECTED,
      remark: rejectionReason,
    });

    const result = await service.decideBooking(
      adminUser,
      'example-pending-booking2-id',
      'REJECT',
      rejectionReason,
    );

    expect(result.code).toBe('booking_rejected');
    expect(result.booking.status).toBe(BookingStatus.REJECTED);
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: BookingStatus.REJECTED,
          remark: rejectionReason,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-03-015: Reject a pending booking without providing a reason
  // =========================================================================
  it('UT-03-015: Reject a pending booking without providing a reason', async () => {
    const adminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };

    mockPrisma.booking.findUnique.mockResolvedValue({
      booking_id: 'example-pending-booking3-id',
      status: BookingStatus.PENDING,
      user_id: 'student-01',
      booking_method: BookingMethod.PAYMENT_PROOF,
      equipment: { lab_id: 'lab-01', equipment_name: 'Nanodrop' },
    });

    await expect(
      service.decideBooking(adminUser, 'example-pending-booking3-id', 'REJECT', ''),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.decideBooking(adminUser, 'example-pending-booking3-id', 'REJECT', ''),
    ).rejects.toMatchObject({
      response: { code: 'remark_required' },
    });

    expect(mockPrisma.booking.update).not.toHaveBeenCalled();
  });
});
