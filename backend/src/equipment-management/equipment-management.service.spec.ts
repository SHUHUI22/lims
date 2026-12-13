import { Test, TestingModule } from '@nestjs/testing';
import { EquipmentManagementService } from './equipment-management.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { EquipmentStatus, ChargingType, Prisma } from '@prisma/client';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { createValidationPipe } from '../common/validation/validation.pipe';

// Making a real QR image is slow and not what these tests check; StorageService is mocked anyway
jest.mock('qrcode', () => ({ toBuffer: jest.fn().mockResolvedValue(Buffer.from('qr')) }));

const validationPipe = createValidationPipe();

describe('EquipmentManagementService - Module 5: Equipment Management Module (UT-05-001 - UT-05-006)', () => {
  let service: EquipmentManagementService;
  let mockPrisma: any;
  let mockStorage: any;

  const mockAdminUser = {
    user_id: 'admin-user-01',
    role: 'SUPER_ADMIN',
  };

  const mockLab = {
    lab_id: 'lab-infra-01',
    lab_name: 'INFRA Microbiology',
    location: 'INFRA Microbiology',
    lab_admins: [{ user_id: 'admin-user-01' }],
  };

  const mockPic = {
    user: { user_id: 'admin-user-01', full_name: 'LIMS Lab Admin 1', email: 'admin@um.edu.my' },
  };

  beforeEach(async () => {
    mockPrisma = {
      laboratory: {
        findFirst: jest.fn().mockResolvedValue(mockLab),
      },
      labAdmin: {
        // how many of the chosen PICs are admins of the lab
        count: jest.fn().mockResolvedValue(1),
      },
      equipment: {
        create: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({}),
      },
      equipmentProcessingSlot: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    mockStorage = {
      uploadBuffer: jest.fn().mockResolvedValue('/uploads/equipment/qrs/mock-qr.png'),
      deleteFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EquipmentManagementService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<EquipmentManagementService>(EquipmentManagementService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-05-001: Add new equipment with valid details (time-based charging)
  // =========================================================================
  it('UT-05-001: Add new equipment with valid details (time-based charging)', async () => {
    const createdEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      status: EquipmentStatus.ACTIVE,
      purchase_date: new Date('2024-01-15'),
      purchase_value: new Prisma.Decimal(45000),
      serial_number: 'ND-2024-8891',
      charging_type: ChargingType.TIME,
      max_hours_per_booking: 4,
      rate_per_hour_internal: new Prisma.Decimal(30),
      rate_per_hour_external: new Prisma.Decimal(50),
      description: 'It can measure DNA, RNA or protein concentrations in the UV/visible light range.',
      pics: [mockPic],
      image_url: '/uploads/equipment/nanodrop.jpg',
      qr_url: '/uploads/equipment/qrs/eq-nanodrop-01.png',
      lab: mockLab,
      processing_slots: [],
    };

    mockPrisma.equipment.create.mockResolvedValue(createdEquipment);
    mockPrisma.equipment.update.mockResolvedValue(createdEquipment);

    const dto: CreateEquipmentDto = {
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      lab_location: 'INFRA Microbiology',
      status: EquipmentStatus.ACTIVE,
      purchase_date: '2024-01-15',
      purchase_value: '45000',
      serial_number: 'ND-2024-8891',
      charging_type: ChargingType.TIME,
      max_hours_slot: '4',
      rate_hour_internal: '30',
      rate_hour_external: '50',
      pic_user_ids: 'admin-user-01',
      item_description: 'It can measure DNA, RNA or protein concentrations in the UV/visible light range.',
    };

    const mockFile = { filename: 'nanodrop.jpg' };
    const result = await service.createEquipment(mockAdminUser, dto, mockFile);

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_created');
    expect(result.equipment.equipment_name).toBe('Nanodrop');
    expect(result.equipment.tag_number).toBe('TAG-01');
    expect(result.equipment.charging_type).toBe(ChargingType.TIME);
    expect(result.equipment.qr_url).toBeDefined();
    expect(result.equipment.pics).toEqual([mockPic.user]);
    expect(mockPrisma.labAdmin.count).toHaveBeenCalledWith({
      where: { lab_id: 'lab-infra-01', user_id: { in: ['admin-user-01'] } },
    });
    expect(mockPrisma.equipment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ pics: { create: [{ user_id: 'admin-user-01' }] } }),
      }),
    );
  });

  it('UT-05-001c: Require at least one PIC', async () => {
    // the validation pipe refuses an empty PIC list
    await expect(
      validationPipe.transform(
        {
          equipment_name: 'Nanodrop',
          tag_number: 'TAG-01',
          category: 'Spectroscopy',
          lab_location: 'INFRA Microbiology',
          charging_type: ChargingType.TIME,
          max_hours_slot: '4',
          rate_hour_internal: '30',
          rate_hour_external: '50',
          pic_user_ids: '  ',
        },
        { type: 'body', metatype: CreateEquipmentDto },
      ),
    ).rejects.toMatchObject({ response: { code: 'validation_failed', fields: ['pic_user_ids'] } });

    // and the service refuses a list with only separators in it
    await expect(
      service.createEquipment(mockAdminUser, {
        equipment_name: 'Nanodrop',
        tag_number: 'TAG-01',
        category: 'Spectroscopy',
        lab_location: 'INFRA Microbiology',
        charging_type: ChargingType.TIME,
        pic_user_ids: ' , ',
      }),
    ).rejects.toMatchObject({ response: { code: 'validation_failed', fields: ['pic_user_ids'] } });
    expect(mockPrisma.equipment.create).not.toHaveBeenCalled();
  });

  it('UT-05-001b: Refuse a PIC who is not an admin of the equipment\'s lab', async () => {
    mockPrisma.labAdmin.count.mockResolvedValue(1); // only one of the two is an admin of the lab

    const dto: CreateEquipmentDto = {
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      lab_location: 'INFRA Microbiology',
      charging_type: ChargingType.TIME,
      max_hours_slot: '4',
      rate_hour_internal: '30',
      rate_hour_external: '50',
      pic_user_ids: 'admin-user-01, someone-else, admin-user-01',
    };

    await expect(service.createEquipment(mockAdminUser, dto)).rejects.toMatchObject({
      response: { code: 'invalid_pic' },
    });
    expect(mockPrisma.labAdmin.count).toHaveBeenCalledWith({
      where: { lab_id: 'lab-infra-01', user_id: { in: ['admin-user-01', 'someone-else'] } },
    });
    expect(mockPrisma.equipment.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-05-002: Add new equipment with valid details (sample-based charging)
  // =========================================================================
  it('UT-05-002: Add new equipment with valid details (sample-based charging)', async () => {
    const processingSlotsData = [
      { start_time: '09:00 AM', end_time: '01:00 PM', max_sample_capacity: '5' },
      { start_time: '02:00 PM', end_time: '05:00 PM', max_sample_capacity: '3' },
    ];

    const createdEquipment = {
      equipment_id: 'eq-gcms-02',
      equipment_name: 'Gas Chromatography-Mass Spectrometer (GC-MS)',
      tag_number: 'TAG-02',
      category: 'Chromatography',
      status: EquipmentStatus.ACTIVE,
      purchase_date: new Date('2024-03-10'),
      purchase_value: new Prisma.Decimal(25000),
      serial_number: 'GCMS-2024-002',
      charging_type: ChargingType.SAMPLE,
      max_samples_per_day: 8,
      avg_duration_per_sample: new Prisma.Decimal(1),
      rate_per_sample_internal: new Prisma.Decimal(25),
      rate_per_sample_external: new Prisma.Decimal(45),
      description: 'High-resolution GC-MS system for qualitative and quantitative analysis of volatile organic compounds.',
      pics: [mockPic],
      image_url: '/uploads/equipment/gcms.jpg',
      qr_url: '/uploads/equipment/qrs/eq-gcms-02.png',
      lab: mockLab,
      processing_slots: processingSlotsData.map((s, idx) => ({
        slot_id: `slot-${idx + 1}`,
        start_time: s.start_time,
        end_time: s.end_time,
        max_sample_capacity: Number(s.max_sample_capacity),
      })),
    };

    mockPrisma.equipment.create.mockResolvedValue(createdEquipment);
    mockPrisma.equipment.update.mockResolvedValue(createdEquipment);

    const dto: CreateEquipmentDto = {
      equipment_name: 'Gas Chromatography-Mass Spectrometer (GC-MS)',
      tag_number: 'TAG-02',
      category: 'Chromatography',
      lab_location: 'INFRA Microbiology',
      status: EquipmentStatus.ACTIVE,
      purchase_date: '2024-03-10',
      purchase_value: '25000',
      serial_number: 'GCMS-2024-002',
      charging_type: ChargingType.SAMPLE,
      max_samples_per_day: '8',
      avg_duration_per_sample: '1',
      rate_sample_internal: '25',
      rate_sample_external: '45',
      processing_slots: JSON.stringify(processingSlotsData),
      pic_user_ids: 'admin-user-01',
      item_description: 'High-resolution GC-MS system for qualitative and quantitative analysis of volatile organic compounds.',
    };

    const mockFile = { filename: 'gcms.jpg' };
    const result = await service.createEquipment(mockAdminUser, dto, mockFile);

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_created');
    expect(result.equipment.equipment_name).toBe('Gas Chromatography-Mass Spectrometer (GC-MS)');
    expect(result.equipment.charging_type).toBe(ChargingType.SAMPLE);
    expect(result.equipment.processing_slots.length).toBe(2);
    expect(mockPrisma.equipment.create).toHaveBeenCalled();
  });

  // =========================================================================
  // UT-05-003: Add equipment with missing required fields
  // =========================================================================
  it('UT-05-003: Add equipment with missing required fields', async () => {
    // 1. DTO validation fails when required fields like equipment_name are empty
    const dtoInstance = plainToInstance(CreateEquipmentDto, {
      equipment_name: '', // Empty required field
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      lab_location: 'INFRA Microbiology',
      purchase_date: '2024-01-15',
    });

    const validationErrors = await validate(dtoInstance);
    expect(validationErrors.length).toBeGreaterThan(0);
    const nameError = validationErrors.find((err) => err.property === 'equipment_name');
    expect(nameError).toBeDefined();
    expect(nameError?.constraints).toHaveProperty('isNotEmpty');

    // 2. The global validation pipe trims lab_location and rejects it when blank
    await expect(
      validationPipe.transform(
        {
          equipment_name: 'Nanodrop',
          tag_number: 'TAG-01',
          category: 'Spectroscopy',
          lab_location: '   ', // Blank lab location
          pic_user_ids: 'admin-user-01',
          max_hours_slot: '4',
          rate_hour_internal: '30',
          rate_hour_external: '50',
        },
        { type: 'body', metatype: CreateEquipmentDto },
      ),
    ).rejects.toMatchObject({ response: { code: 'validation_failed', fields: ['lab_location'] } });
    expect(mockPrisma.equipment.create).not.toHaveBeenCalled();
  });

  // The server requires each charging type's own fields, and checks the processing slots
  it('UT-05-003b: Enforce the fields required by the charging type', async () => {
    const base = {
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      lab_location: 'INFRA Microbiology',
      pic_user_ids: 'admin-user-01',
    };
    const validateBody = (body: Record<string, unknown>) => validationPipe.transform(body, { type: 'body', metatype: CreateEquipmentDto });

    // per hour: the hourly fields are required, and the sample fields are not
    await expect(
      validateBody({
        ...base,
        charging_type: ChargingType.TIME,
        max_hours_slot: '4',
        rate_hour_internal: '30',
      }),
    ).rejects.toMatchObject({
      response: { code: 'validation_failed', fields: ['rate_hour_external'] },
    });
    await expect(
      validateBody({
        ...base,
        charging_type: ChargingType.TIME,
        max_hours_slot: '4',
        rate_hour_internal: '30',
        rate_hour_external: '50',
        rate_sample_internal: '',
      }),
    ).resolves.toBeDefined();

    // per sample: the sample fields and the slots are required, and the hourly fields are not
    await expect(
      validateBody({
        ...base,
        charging_type: ChargingType.SAMPLE,
        max_samples_per_day: '8',
        rate_hour_internal: '',
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'validation_failed',
        fields: ['avg_duration_per_sample', 'rate_sample_internal', 'rate_sample_external', 'processing_slots'],
      },
    });

    // the slots themselves are checked before anything is saved
    const sampleDto = {
      ...base,
      charging_type: ChargingType.SAMPLE,
      max_samples_per_day: '8',
      avg_duration_per_sample: '1',
      rate_sample_internal: '25',
      rate_sample_external: '45',
    } as CreateEquipmentDto;
    const slots = (list: unknown) => ({ ...sampleDto, processing_slots: JSON.stringify(list) });

    await expect(service.createEquipment(mockAdminUser, { ...sampleDto, processing_slots: 'not json' })).rejects.toMatchObject({
      response: { code: 'invalid_processing_slots' },
    });
    await expect(service.createEquipment(mockAdminUser, slots([]))).rejects.toMatchObject({
      response: { code: 'invalid_processing_slots' },
    });
    await expect(
      service.createEquipment(mockAdminUser, slots([{ start_time: '09:00', end_time: '', max_sample_capacity: '5' }])),
    ).rejects.toMatchObject({ response: { code: 'invalid_processing_slots' } });
    await expect(
      service.createEquipment(
        mockAdminUser,
        slots([
          { start_time: '09:00', end_time: '12:00', max_sample_capacity: '5' },
          { start_time: '13:00', end_time: '17:00', max_sample_capacity: '5' },
        ]),
      ),
    ).rejects.toMatchObject({ response: { code: 'slot_capacity_exceeds_daily_max' } });
    expect(mockPrisma.equipment.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // UT-05-004: View equipment details
  // =========================================================================
  it('UT-05-004: View equipment details', async () => {
    const existingEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      status: EquipmentStatus.ACTIVE,
      purchase_date: new Date('2024-01-15'),
      purchase_value: new Prisma.Decimal(45000),
      serial_number: 'ND-2024-8891',
      charging_type: ChargingType.TIME,
      max_hours_per_booking: 4,
      rate_per_hour_internal: new Prisma.Decimal(30),
      rate_per_hour_external: new Prisma.Decimal(50),
      description: 'It can measure DNA, RNA or protein concentrations in the UV/visible light range.',
      pics: [mockPic],
      image_url: '/uploads/equipment/nanodrop.jpg',
      qr_url: '/uploads/equipment/qrs/eq-nanodrop-01.png',
      lab: mockLab,
      processing_slots: [],
    };

    mockPrisma.equipment.findUnique.mockResolvedValue(existingEquipment);

    const result = await service.getEquipmentById(mockAdminUser, 'eq-nanodrop-01');

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_found');
    expect(result.equipment.equipment_name).toBe('Nanodrop');
    expect(result.equipment.tag_number).toBe('TAG-01');
    expect(result.equipment.status).toBe(EquipmentStatus.ACTIVE);
  });

  // =========================================================================
  // UT-05-005: Update existing equipment details
  // =========================================================================
  it('UT-05-005: Update existing equipment details', async () => {
    const existingEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      status: EquipmentStatus.ACTIVE,
      purchase_date: new Date('2024-01-15'),
      purchase_value: new Prisma.Decimal(45000),
      serial_number: 'ND-2024-8891',
      charging_type: ChargingType.TIME,
      max_hours_per_booking: 4,
      rate_per_hour_internal: new Prisma.Decimal(30),
      rate_per_hour_external: new Prisma.Decimal(50),
      description: 'It can measure DNA, RNA or protein concentrations.',
      image_url: '/uploads/equipment/nanodrop.jpg',
      lab: mockLab,
      processing_slots: [],
    };

    const updatedEquipment = {
      ...existingEquipment,
      status: EquipmentStatus.MAINTENANCE, // Status changed to Maintenance
      rate_per_hour_internal: new Prisma.Decimal(35),
      rate_per_hour_external: new Prisma.Decimal(60),
    };

    mockPrisma.equipment.findUnique.mockResolvedValue(existingEquipment);
    mockPrisma.equipment.update.mockResolvedValue(updatedEquipment);

    const dto: CreateEquipmentDto = {
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      lab_location: 'INFRA Microbiology',
      status: EquipmentStatus.MAINTENANCE,
      max_hours_slot: '4',
      rate_hour_internal: '35',
      rate_hour_external: '60',
      pic_user_ids: 'admin-user-01',
    };

    const result = await service.updateEquipment(mockAdminUser, 'eq-nanodrop-01', dto);

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_updated');
    expect(result.equipment.status).toBe(EquipmentStatus.MAINTENANCE);
    expect(mockPrisma.equipment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { equipment_id: 'eq-nanodrop-01' },
        data: expect.objectContaining({
          status: EquipmentStatus.MAINTENANCE,
          // the PIC list is replaced with the one from the form
          pics: { deleteMany: {}, create: [{ user_id: 'admin-user-01' }] },
        }),
      }),
    );
  });

  // =========================================================================
  // UT-05-006: Delete an equipment
  // =========================================================================
  it('UT-05-006: Delete an equipment', async () => {
    const existingEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      image_url: '/uploads/equipment/nanodrop.jpg',
      qr_url: '/uploads/equipment/qrs/eq-nanodrop-01.png',
      lab: mockLab,
    };

    mockPrisma.equipment.findUnique.mockResolvedValue(existingEquipment);
    mockPrisma.equipment.delete.mockResolvedValue(existingEquipment);

    const result = await service.deleteEquipment(mockAdminUser, 'eq-nanodrop-01');

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_deleted');
    expect(mockStorage.deleteFile).toHaveBeenCalledWith(existingEquipment.image_url);
    expect(mockStorage.deleteFile).toHaveBeenCalledWith(existingEquipment.qr_url);
    expect(mockPrisma.equipment.delete).toHaveBeenCalledWith({
      where: { equipment_id: 'eq-nanodrop-01' },
    });
  });
});
