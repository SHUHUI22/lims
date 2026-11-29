import { Test, TestingModule } from '@nestjs/testing';
import { SurveysService } from './surveys.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('SurveysService - Module 7: Result Management Module', () => {
  let service: SurveysService;
  let mockPrisma: any;
  let mockNotification: any;

  beforeEach(async () => {
    mockPrisma = {
      booking: {
        findUnique: jest.fn(),
      },
      surveyResponse: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      surveyAnswer: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      surveyQuestion: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        aggregate: jest.fn().mockResolvedValue({ _max: { display_order: 0 } }),
      },
      labAdmin: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb) => cb(mockPrisma)),
    };

    mockNotification = {
      createNotification: jest.fn().mockResolvedValue({}),
      createResultNotification: jest.fn().mockResolvedValue({}),
      dispatchNotification: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SurveysService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotification },
      ],
    }).compile();

    service = module.get<SurveysService>(SurveysService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have SurveysService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // UT-07-007: Add a new survey question
  // =========================================================================
  it('UT-07-007: Add a new survey question', async () => {
    const questionData = {
      section: 'Staff',
      description: 'Professional',
    };

    mockPrisma.surveyQuestion.findFirst.mockResolvedValue({
      display_order: 3,
      section: 'Staff',
    });

    const mockCreatedQuestion = {
      question_id: 'q-new-001',
      section: 'Staff',
      description: 'Professional',
      display_order: 4,
      is_active: true,
    };

    mockPrisma.surveyQuestion.create.mockResolvedValue(mockCreatedQuestion);

    const result = await service.createQuestion(questionData);

    expect(result).toBeDefined();
    expect(result.section).toBe('Staff');
    expect(result.description).toBe('Professional');
    expect(result.is_active).toBe(true);
    expect(mockPrisma.surveyQuestion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        section: 'Staff',
        description: 'Professional',
        is_active: true,
      }),
    });
  });

  // =========================================================================
  // UT-07-008: Edit a survey question
  // =========================================================================
  it('UT-07-008: Edit a survey question', async () => {
    const questionId = 'q-001';
    const existingQuestion = {
      question_id: questionId,
      section: 'Staff',
      description: 'Professional',
      display_order: 4,
      is_active: true,
    };

    const updatedData = {
      description: 'The laboratory staff were professional and helpful.',
    };

    const mockUpdatedQuestion = {
      ...existingQuestion,
      description: updatedData.description,
    };

    mockPrisma.surveyQuestion.findUnique.mockResolvedValue(existingQuestion);
    mockPrisma.surveyQuestion.update.mockResolvedValue(mockUpdatedQuestion);

    const result = await service.updateQuestion(questionId, updatedData);

    expect(result).toBeDefined();
    expect(result.description).toBe('The laboratory staff were professional and helpful.');
    expect(mockPrisma.surveyQuestion.update).toHaveBeenCalledWith({
      where: { question_id: questionId },
      data: expect.objectContaining({
        description: 'The laboratory staff were professional and helpful.',
      }),
    });
  });

  // =========================================================================
  // UT-07-010: Submit customer feedback survey for a completed booking
  // =========================================================================
  it('UT-07-010: Submit customer feedback survey for a completed booking', async () => {
    const userId = 'student-ali';
    const bookingId = 'completed-booking-001';
    const comment = 'The lab facilities were clean, and the PIC provided prompt assistance.';
    const ratings = {
      'q-001': 5,
      'q-002': 4,
    };

    const mockBooking = {
      booking_id: bookingId,
      user_id: userId,
      status: 'COMPLETED',
      equipment: { equipment_name: 'Nanodrop', lab_id: 'lab-01' },
      user: { full_name: 'Ali', email: 'ali@um.edu.my' },
      result: { classification: 'NON_ISO' },
    };

    const activeQuestions = [
      { question_id: 'q-001', description: 'Equipment Cleanliness', is_active: true },
      { question_id: 'q-002', description: 'Staff Professionalism', is_active: true },
    ];

    mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);
    mockPrisma.surveyResponse.findUnique.mockResolvedValue(null);
    mockPrisma.surveyQuestion.findMany.mockResolvedValue(activeQuestions);

    const mockSavedResponse = {
      survey_id: 'survey-resp-001',
      booking_id: bookingId,
      user_id: userId,
      comment,
    };

    mockPrisma.surveyResponse.create.mockResolvedValue(mockSavedResponse);

    const result = await service.submitSurvey(userId, bookingId, comment, ratings);

    expect(result).toBeDefined();
    expect(result.survey_id).toBe('survey-resp-001');
    expect(mockPrisma.surveyResponse.create).toHaveBeenCalledWith({
      data: {
        booking_id: bookingId,
        user_id: userId,
        comment,
      },
    });
    expect(mockPrisma.surveyAnswer.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ question_id: 'q-001', rating: 5 }),
        expect.objectContaining({ question_id: 'q-002', rating: 4 }),
      ]),
    });
  });
});
