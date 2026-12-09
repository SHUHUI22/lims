import { Test, TestingModule } from '@nestjs/testing';
import { CalibrationService } from './calibration.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

describe('CalibrationService - Module 5: Equipment Management Module (UT-05-013 - UT-05-016)', () => {
  let service: CalibrationService;
  let mockPrisma: any;
  let mockStorage: any;

  const equipmentId = 'eq-nanodrop-01';

  beforeEach(async () => {
    mockPrisma = {
      calibrationRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn().mockResolvedValue({}),
      },
    };

    mockStorage = {
      deleteFile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CalibrationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<CalibrationService>(CalibrationService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // UT-05-013: Record equipment calibration history
  // =========================================================================
  it('UT-05-013: Record equipment calibration history', async () => {
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 1); // 1 year in future -> VALID

    const createdRecord = {
      calibration_id: 'cal-001',
      equipment_id: equipmentId,
      date: new Date('2026-10-05'),
      calibrated_by: 'SIRIM QAS International',
      certificate_no: 'CAL-2026-ND01',
      next_calibration: futureDate,
      status: 'VALID',
      file_url: '/uploads/equipment/certificates/calibration_cert_nd01.pdf',
    };

    mockPrisma.calibrationRecord.create.mockResolvedValue(createdRecord);

    const mockFile = { filename: 'calibration_cert_nd01.pdf' };
    const result = await service.createRecord(
      equipmentId,
      {
        date: '2026-10-05',
        calibrated_by: 'SIRIM QAS International',
        certificate_no: 'CAL-2026-ND01',
        next_calibration: futureDate.toISOString().split('T')[0],
      },
      mockFile,
    );

    expect(result).toBeDefined();
    expect(result.calibration_id).toBe('cal-001');
    expect(result.certificate_no).toBe('CAL-2026-ND01');
    expect(result.file_url).toContain('calibration_cert_nd01.pdf');
    expect(mockPrisma.calibrationRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          equipment_id: equipmentId,
          certificate_no: 'CAL-2026-ND01',
          status: 'VALID',
        }),
      }),
    );
  });

  // =========================================================================
  // UT-05-014: Edit an equipment calibration record
  // =========================================================================
  it('UT-05-014: Edit an equipment calibration record', async () => {
    const calibrationId = 'cal-001';
    const newNextCalibrationDate = new Date('2027-10-15');

    const updatedRecord = {
      calibration_id: calibrationId,
      equipment_id: equipmentId,
      date: new Date('2026-10-05'),
      calibrated_by: 'SIRIM QAS International',
      certificate_no: 'CAL-2026-ND01',
      next_calibration: newNextCalibrationDate,
      status: 'VALID',
    };

    mockPrisma.calibrationRecord.update.mockResolvedValue(updatedRecord);

    const result = await service.updateRecord(equipmentId, calibrationId, {
      next_calibration: '2027-10-15',
    });

    expect(result).toBeDefined();
    expect(result.next_calibration).toBe('2027-10-15');
    expect(mockPrisma.calibrationRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { calibration_id: calibrationId, equipment_id: equipmentId },
        data: expect.objectContaining({
          next_calibration: newNextCalibrationDate,
        }),
      }),
    );
  });

  // =========================================================================
  // UT-05-015: Delete an equipment calibration record
  // =========================================================================
  it('UT-05-015: Delete an equipment calibration record', async () => {
    const calibrationId = 'cal-001';
    const existingRecord = {
      calibration_id: calibrationId,
      file_url: '/uploads/equipment/certificates/calibration_cert_nd01.pdf',
    };

    mockPrisma.calibrationRecord.findUnique.mockResolvedValue(existingRecord);

    const result = await service.deleteRecord(equipmentId, calibrationId);

    expect(result).toEqual({ success: true });
    expect(mockStorage.deleteFile).toHaveBeenCalledWith(existingRecord.file_url);
    expect(mockPrisma.calibrationRecord.delete).toHaveBeenCalledWith({
      where: { calibration_id: calibrationId, equipment_id: equipmentId },
    });
  });

  // =========================================================================
  // UT-05-016: Show an expired calibration status when the next calibration date has passed
  // =========================================================================
  it('UT-05-016: Show an expired calibration status when the next calibration date has passed', async () => {
    const pastCalibrationDate = new Date('2023-01-15'); // Past date -> EXPIRED

    mockPrisma.calibrationRecord.findMany.mockResolvedValue([
      {
        calibration_id: 'cal-expired-01',
        equipment_id: equipmentId,
        date: new Date('2022-01-15'),
        calibrated_by: 'SIRIM QAS International',
        certificate_no: 'CAL-2022-OLD',
        next_calibration: pastCalibrationDate,
        status: 'VALID', // stored status
      },
    ]);

    const history = await service.getHistory(equipmentId);

    expect(history.length).toBe(1);
    expect(history[0].calibration_id).toBe('cal-expired-01');
    expect(history[0].status).toBe('EXPIRED'); // Dynamically evaluated as EXPIRED
  });
});
