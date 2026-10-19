import { Test, TestingModule } from '@nestjs/testing';
import { EquipmentManagementService } from './equipment-management.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

describe('EquipmentManagementService', () => {
  let service: EquipmentManagementService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EquipmentManagementService,
        {
          provide: PrismaService,
          useValue: {},
        },
        {
          provide: StorageService,
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<EquipmentManagementService>(EquipmentManagementService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
