import { Test, TestingModule } from '@nestjs/testing';
import { EquipmentManagementService } from './equipment-management.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { EquipmentStatus } from '@prisma/client';

describe('EquipmentQR - Module 6: QR & Usage Tracking Module (UT-06-001 - UT-06-002)', () => {
  let service: EquipmentManagementService;
  let mockPrisma: any;
  let mockStorage: any;

  const mockAdminUser = { user_id: 'admin-01', role: 'SUPER_ADMIN' };
  const mockLab = { lab_id: 'lab-01', lab_name: 'INFRA Microbiology' };

  beforeEach(async () => {
    mockPrisma = {
      equipment: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    mockStorage = {
      uploadBuffer: jest.fn().mockResolvedValue('/uploads/equipment/qrs/new-qr.png'),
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
  // UT-06-001: View and download an equipment QR code
  // =========================================================================
  it('UT-06-001: View and download an equipment QR code', async () => {
    const existingEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      tag_number: 'TAG-01',
      category: 'Spectroscopy',
      status: EquipmentStatus.ACTIVE,
      qr_url: '/uploads/equipment/qrs/eq-nanodrop-01.png',
      qr_token: 'valid-qr-token-12345',
      lab: mockLab,
      processing_slots: [],
    };

    mockPrisma.equipment.findUnique.mockResolvedValue(existingEquipment);

    const result = await service.getEquipmentById(mockAdminUser, 'eq-nanodrop-01');

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_found');
    expect(result.equipment.equipment_name).toBe('Nanodrop');
    expect(result.equipment.qr_url).toBe('/uploads/equipment/qrs/eq-nanodrop-01.png');
  });

  // =========================================================================
  // UT-06-002: Regenerate an equipment QR code
  // =========================================================================
  it('UT-06-002: Regenerate an equipment QR code', async () => {
    const existingEquipment = {
      equipment_id: 'eq-nanodrop-01',
      equipment_name: 'Nanodrop',
      qr_url: '/uploads/equipment/qrs/old-qr.png',
      qr_token: 'valid-qr-token-67890',
      lab: mockLab,
      processing_slots: [],
    };

    mockPrisma.equipment.findUnique.mockResolvedValue(existingEquipment);
    mockStorage.uploadBuffer.mockResolvedValue('/uploads/equipment/qrs/new-qr.png');

    const updatedEquipment = {
      ...existingEquipment,
      qr_url: '/uploads/equipment/qrs/new-qr.png',
      qr_token: 'newly-randomized-qr-token',
    };
    mockPrisma.equipment.update.mockResolvedValue(updatedEquipment);

    const result = await service.regenerateEquipmentQr(mockAdminUser, 'eq-nanodrop-01');

    expect(result).toBeDefined();
    expect(result.code).toBe('equipment_qr_regenerated');
    expect(mockStorage.deleteFile).toHaveBeenCalledWith('/uploads/equipment/qrs/old-qr.png');
    expect(mockPrisma.equipment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { equipment_id: 'eq-nanodrop-01' },
        data: expect.objectContaining({
          qr_url: '/uploads/equipment/qrs/new-qr.png',
          qr_token: expect.any(String),
        }),
      }),
    );
  }, 15000);
});
