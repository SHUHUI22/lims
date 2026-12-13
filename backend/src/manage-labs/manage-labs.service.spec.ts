import { Test, TestingModule } from '@nestjs/testing';
import { ManageLabsService } from './manage-labs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ManageLabsService', () => {
  let service: ManageLabsService;
  let prisma: any;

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
            user: {
              findMany: jest.fn().mockResolvedValue([]),
            },
          },
        },
      ],
    }).compile();

    service = module.get<ManageLabsService>(ManageLabsService);
    prisma = module.get(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('searchAdminCandidates', () => {
    it('finds only lab admins, by name, email or staff ID', async () => {
      await service.searchAdminCandidates('  lim  ');

      const args = prisma.user.findMany.mock.calls[0][0];
      expect(args.where.role).toEqual({ role_name: 'LAB_ADMIN' });
      expect(args.where.OR).toHaveLength(3);
      expect(args.where.OR[0]).toEqual({ full_name: { contains: 'lim', mode: 'insensitive' } });
    });

    it('leaves out admins already in the lab, and caps the page size at 50', async () => {
      await service.searchAdminCandidates('', 500, 0, 'lab-1');

      const args = prisma.user.findMany.mock.calls[0][0];
      expect(args.where.internal_user).toEqual({
        is: { lab_admins: { none: { lab_id: 'lab-1' } } },
      });
      expect(args.where.OR).toBeUndefined();
      expect(args.take).toBe(50);
    });
  });
});
