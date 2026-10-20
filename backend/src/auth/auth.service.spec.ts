import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';

import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { MockUmService } from '../mock-um/mock-um.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
            role: { findUnique: jest.fn() },
            faculty: { findFirst: jest.fn(), findUnique: jest.fn() },
            department: { findFirst: jest.fn(), findUnique: jest.fn() },
            internalUser: { update: jest.fn() },
          },
        },
        {
          provide: JwtService,
          useValue: { sign: jest.fn().mockReturnValue('mock-token') },
        },
        {
          provide: MailerService,
          useValue: { sendMail: jest.fn() },
        },
        {
          provide: MockUmService,
          useValue: {
             getUserByEmail: jest.fn(),
             getStaffList: jest.fn().mockReturnValue([]),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
