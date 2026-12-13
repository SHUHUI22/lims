import { Test, TestingModule } from '@nestjs/testing';
import { ResultsService } from './results.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { ResultClassification } from '@prisma/client';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('ResultsService - Module 7: Result Management Module', () => {
  let service: ResultsService;
  let mockPrisma: any;
  let mockNotification: any;

  beforeEach(async () => {
    mockPrisma = {
      booking: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      result: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
      surveyResponse: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      notification: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      user: {
        findUnique: jest.fn(),
      },
      labAdmin: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };

    mockNotification = {
      createResultNotification: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResultsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotification },
      ],
    }).compile();

    service = module.get<ResultsService>(ResultsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have ResultsService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-07-001: Upload a non-confidential lab result (Non-ISO)
  // =========================================================================
  it('UT-07-001: Upload a non-confidential lab result (Non-ISO)', async () => {
    const uploaderId = 'admin-01';
    const uploader = { user_id: uploaderId, role: 'SUPER_ADMIN' };
    const bookingId = 'completed-booking-001';
    const fileUrl = JSON.stringify({
      file_url: '/uploads/results/nanodrop_absorbance_report.pdf',
      original_name: 'nanodrop_absorbance_report.pdf',
    });
    const remark = 'Completed UV-Vis absorbance analysis.';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
    };

    const mockSavedResult = {
      result_id: 'result-001',
      booking_id: bookingId,
      classification: ResultClassification.NON_ISO,
      file_url: fileUrl,
      remark: remark,
      uploaded_by: uploaderId,
      submitted_at: new Date(),
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);
    mockPrisma.result.upsert.mockResolvedValue(mockSavedResult);

    const result = await service.uploadResult(
      uploader,
      bookingId,
      ResultClassification.NON_ISO,
      fileUrl,
      remark,
    );

    expect(result).toBeDefined();
    expect(result.classification).toBe(ResultClassification.NON_ISO);
    expect(result.file_url).toBe(fileUrl);
    expect(result.remark).toBe(remark);
    expect(mockPrisma.result.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { booking_id: bookingId },
        create: expect.objectContaining({
          booking_id: bookingId,
          classification: ResultClassification.NON_ISO,
          file_url: fileUrl,
          remark: remark,
          uploaded_by: uploaderId,
        }),
      }),
    );
    expect(mockNotification.createResultNotification).toHaveBeenCalledWith(
      'student-ali',
      expect.objectContaining({
        code: 'result_ready',
        text: expect.stringContaining('available'),
      }),
      expect.any(String),
      expect.any(String),
      expect.any(String),
    );
  });

  // =========================================================================
  // UT-07-002: Upload a non-confidential lab result (Non-ISO) without attaching a file
  // =========================================================================
  it('UT-07-002: Upload a non-confidential lab result (Non-ISO) without attaching a file', async () => {
    const uploaderId = 'admin-01';
    const uploader = { user_id: uploaderId, role: 'SUPER_ADMIN' };
    const bookingId = 'completed-booking-001';
    const remark = 'Completed UV-Vis absorbance analysis.';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);

    await expect(
      service.uploadResult(
        uploader,
        bookingId,
        ResultClassification.NON_ISO,
        null,
        remark,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.uploadResult(
        uploader,
        bookingId,
        ResultClassification.NON_ISO,
        null,
        remark,
      ),
    ).rejects.toMatchObject({ response: { code: 'result_file_required' } });

    expect(mockPrisma.result.upsert).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-07-003: Record confidential laboratory result details (ISO / Industrial)
  // =========================================================================
  it('UT-07-003: Record confidential laboratory result details (ISO / Industrial)', async () => {
    const uploaderId = 'admin-01';
    const uploader = { user_id: uploaderId, role: 'SUPER_ADMIN' };
    const bookingId = 'completed-booking-002';
    const remark = 'Tested under ISO 17025 standard. Formal certificate dispatched via confidential email.';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'GC-MS', lab_id: 'lab-01' },
    };

    const mockSavedResult = {
      result_id: 'result-002',
      booking_id: bookingId,
      classification: ResultClassification.ISO,
      file_url: null,
      remark: remark,
      uploaded_by: uploaderId,
      submitted_at: new Date(),
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);
    mockPrisma.result.upsert.mockResolvedValue(mockSavedResult);

    const result = await service.uploadResult(
      uploader,
      bookingId,
      ResultClassification.ISO,
      null,
      remark,
    );

    expect(result).toBeDefined();
    expect(result.classification).toBe(ResultClassification.ISO);
    expect(result.file_url).toBeNull();
    expect(result.remark).toBe(remark);
    expect(mockPrisma.result.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { booking_id: bookingId },
        create: expect.objectContaining({
          booking_id: bookingId,
          classification: ResultClassification.ISO,
          file_url: null,
          remark: remark,
          uploaded_by: uploaderId,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-07-004: View all result submissions for monitoring
  // =========================================================================
  it('UT-07-004: View all result submissions for monitoring', async () => {
    const superAdminUser = { user_id: 'superadmin-01', role: 'SUPER_ADMIN' };

    const mockCompletedBookings = [
      {
        booking_id: 'completed-booking-001',
        status: 'COMPLETED',
        equipment: { equipment_name: 'Nanodrop', lab: { lab_name: 'INFRA Microbiology' } },
        user: { full_name: 'Ali', email: 'ali@um.edu.my' },
        result: {
          result_id: 'result-001',
          classification: ResultClassification.NON_ISO,
          file_url: '{"file_url":"/uploads/results/nanodrop.pdf"}',
          uploader: { full_name: 'LIMS Lab Admin', email: 'admin@um.edu.my' },
        },
        survey_response: null,
      },
      {
        booking_id: 'completed-booking-002',
        status: 'COMPLETED',
        equipment: { equipment_name: 'GC-MS', lab: { lab_name: 'Central Analytical Lab' } },
        user: { full_name: 'Siti', email: 'siti@um.edu.my' },
        result: {
          result_id: 'result-002',
          classification: ResultClassification.ISO,
          file_url: null,
          uploader: { full_name: 'Analytical Lab Admin', email: 'admin2@um.edu.my' },
        },
        survey_response: { survey_id: 'survey-001' },
      },
    ];

    mockPrisma.booking.findMany.mockResolvedValue(mockCompletedBookings);

    const bookings = await service.getAdminCompletedBookings(superAdminUser);

    expect(bookings).toBeDefined();
    expect(bookings).toHaveLength(2);
    expect(mockPrisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'COMPLETED' },
      }),
    );
  });

  // =========================================================================
  // UT-07-005: View uploaded result details for a completed booking
  // =========================================================================
  it('UT-07-005: View uploaded result details for a completed booking', async () => {
    const adminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };
    const bookingId = 'completed-booking-001';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
      result: {
        result_id: 'result-001',
        classification: ResultClassification.NON_ISO,
        file_url: JSON.stringify({
          file_url: '/uploads/results/nanodrop_absorbance_report.pdf',
          original_name: 'nanodrop_absorbance_report.pdf',
        }),
        remark: 'Completed UV-Vis absorbance analysis.',
        submitted_at: new Date('2026-11-20T10:00:00Z'),
        uploader: { full_name: 'LIMS Lab Admin', email: 'admin@um.edu.my' },
      },
      survey_response: null,
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);

    const response = await service.downloadResult(adminUser, bookingId);

    expect(response).toBeDefined();
    expect(response.survey_required).toBe(false);
    expect(response.result).toBeDefined();
    expect(response.result?.classification).toBe(ResultClassification.NON_ISO);
    expect(response.result?.remark).toBe('Completed UV-Vis absorbance analysis.');
    expect(response.result?.uploader.full_name).toBe('LIMS Lab Admin');
    expect(response.result?.file_url).toContain('nanodrop_absorbance_report.pdf');
  });

  // =========================================================================
  // UT-07-006: View the customer survey response for a completed booking
  // =========================================================================
  it('UT-07-006: View the customer survey response for a completed booking', async () => {
    const adminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };
    const bookingId = 'completed-booking-001';

    const mockSurveyResponse = {
      survey_id: 'survey-resp-001',
      booking_id: bookingId,
      user_id: 'student-ali',
      comment: 'The lab facilities were clean, and the PIC provided prompt assistance.',
      answers: [
        {
          answer_id: 'ans-001',
          question_id: 'q-001',
          rating: 5,
          question_text_snapshot: 'The equipment was in good condition.',
          question: { section: 'Facility' },
        },
        {
          answer_id: 'ans-002',
          question_id: 'q-002',
          rating: 5,
          question_text_snapshot: 'The PIC provided helpful instructions.',
          question: { section: 'Staff' },
        },
      ],
    };

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
      result: {
        result_id: 'result-001',
        classification: ResultClassification.NON_ISO,
        file_url: '/uploads/results/nanodrop.pdf',
        uploader: { full_name: 'LIMS Lab Admin', email: 'admin@um.edu.my' },
      },
      survey_response: mockSurveyResponse,
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);

    const response = await service.downloadResult(adminUser, bookingId);

    expect(response).toBeDefined();
    expect(response.result?.survey_response).toBeDefined();
    expect(response.result?.survey_response?.comment).toBe(
      'The lab facilities were clean, and the PIC provided prompt assistance.',
    );
    expect(response.result?.survey_response?.answers).toHaveLength(2);
    expect(response.result?.survey_response?.answers[0]?.rating).toBe(5);
  });

  // =========================================================================
  // UT-07-009: Enforce survey completion before accessing the result
  // =========================================================================
  it('UT-07-009: Enforce survey completion before accessing the result', async () => {
    const studentUser = { user_id: 'student-ali', role: 'STUDENT' };
    const bookingId = 'completed-booking-001';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
      result: {
        result_id: 'result-001',
        classification: ResultClassification.NON_ISO,
        file_url: '/uploads/results/nanodrop.pdf',
      },
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);
    // No survey completed yet
    mockPrisma.surveyResponse.findUnique.mockResolvedValue(null);

    const response = await service.downloadResult(studentUser, bookingId);

    expect(response).toBeDefined();
    expect(response.survey_required).toBe(true);
    expect(response.result).toBeUndefined();
  });

  // =========================================================================
  // UT-07-011: Access the result after completing the required survey
  // =========================================================================
  it('UT-07-011: Access the result after completing the required survey', async () => {
    const studentUser = { user_id: 'student-ali', role: 'STUDENT' };
    const bookingId = 'completed-booking-001';

    const mockBooking = {
      booking_id: bookingId,
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
      result: {
        result_id: 'result-001',
        classification: ResultClassification.NON_ISO,
        file_url: JSON.stringify({
          file_url: '/uploads/results/nanodrop_absorbance_report.pdf',
          original_name: 'nanodrop_absorbance_report.pdf',
        }),
        remark: 'Completed UV-Vis absorbance analysis.',
        submitted_at: new Date('2026-11-20T10:00:00Z'),
        uploader: { full_name: 'LIMS Lab Admin', email: 'admin@um.edu.my' },
      },
      survey_response: { survey_id: 'survey-resp-001' },
    };

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);
    // Survey is completed
    mockPrisma.surveyResponse.findUnique.mockResolvedValue({
      survey_id: 'survey-resp-001',
      booking_id: bookingId,
    });

    const response = await service.downloadResult(studentUser, bookingId);

    expect(response).toBeDefined();
    expect(response.survey_required).toBe(false);
    expect(response.result).toBeDefined();
    expect(response.result?.classification).toBe(ResultClassification.NON_ISO);
    expect(response.result?.file_url).toContain('nanodrop_absorbance_report.pdf');
    expect(response.result?.remark).toBe('Completed UV-Vis absorbance analysis.');
  });

  // =========================================================================
  // Only the Super Admin, or an admin of the lab who handles the equipment, may upload
  // =========================================================================
  describe('who may upload a result', () => {
    const completedBooking = (pics: { user_id: string }[]) => ({
      booking_id: 'b-1',
      status: 'COMPLETED',
      user_id: 'student-ali',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01', pics },
    });
    const upload = (user: { user_id: string; role: string }) =>
      service.uploadResult(user, 'b-1', ResultClassification.NON_ISO, '{"file_url":"/r.pdf"}', null);

    it('refuses a lab admin of another lab', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(completedBooking([]));
      mockPrisma.labAdmin.findFirst.mockResolvedValue(null);

      await expect(upload({ user_id: 'admin-other', role: 'LAB_ADMIN' })).rejects.toMatchObject({
        response: { code: 'forbidden' },
      });
      expect(mockPrisma.result.upsert).not.toHaveBeenCalled();
    });

    it('refuses an admin of the lab who is not the equipment\'s PIC', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(completedBooking([{ user_id: 'pic-1' }]));
      mockPrisma.labAdmin.findFirst.mockResolvedValue({ lab_id: 'lab-01', user_id: 'admin-2' });

      await expect(upload({ user_id: 'admin-2', role: 'LAB_ADMIN' })).rejects.toMatchObject({
        response: { code: 'forbidden' },
      });
    });

    it('lets the equipment\'s PIC upload', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(completedBooking([{ user_id: 'pic-1' }]));
      mockPrisma.labAdmin.findFirst.mockResolvedValue({ lab_id: 'lab-01', user_id: 'pic-1' });
      mockPrisma.result.upsert.mockResolvedValue({ result_id: 'r-1' });

      await upload({ user_id: 'pic-1', role: 'LAB_ADMIN' });

      expect(mockPrisma.labAdmin.findFirst).toHaveBeenCalledWith({
        where: { user_id: 'pic-1', lab_id: 'lab-01' },
      });
      expect(mockPrisma.result.upsert).toHaveBeenCalled();
    });
  });
});
