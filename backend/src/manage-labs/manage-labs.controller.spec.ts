import { Test, TestingModule } from '@nestjs/testing';
import { ManageLabsController } from './manage-labs.controller';
import { ManageLabsService } from './manage-labs.service';

describe('ManageLabsController', () => {
  let controller: ManageLabsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ManageLabsController],
      providers: [
        {
          provide: ManageLabsService,
          useValue: {
            getFaculties: jest.fn(),
            getLabs: jest.fn(),
            createLab: jest.fn(),
            updateLab: jest.fn(),
            deleteLab: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<ManageLabsController>(ManageLabsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
