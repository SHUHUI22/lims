import { Test, TestingModule } from '@nestjs/testing';
import { ManageLabsService } from './manage-labs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ManageLabsService', () => {
  let service: ManageLabsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ManageLabsService,
        {
          provide: PrismaService,
          useValue: {
            laboratory: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
              delete: jest.fn(),
            },
            faculty: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
            },
            department: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<ManageLabsService>(ManageLabsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
