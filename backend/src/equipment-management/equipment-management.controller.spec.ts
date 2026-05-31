import { Test, TestingModule } from '@nestjs/testing';
import { EquipmentManagementController } from './equipment-management.controller';
import { EquipmentManagementService } from './equipment-management.service';

describe('EquipmentManagementController', () => {
  let controller: EquipmentManagementController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [EquipmentManagementController],
      providers: [
        {
          provide: EquipmentManagementService,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<EquipmentManagementController>(EquipmentManagementController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
