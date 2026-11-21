import { Test, TestingModule } from '@nestjs/testing';
import { ProfileService } from './profile.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException } from '@nestjs/common';

describe('ProfileService - Module 2: User Profile Module', () => {
  let service: ProfileService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfileService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ProfileService>(ProfileService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have ProfileService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // View Profile Tests
  // =========================================================================
  describe('View Profile Information', () => {
    it('UT-02-001: View profile information for a UM user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-student-01',
        full_name: 'Goh Shu Hui',
        email: '23004975@siswa.um.edu.my',
        contact_number: '0123456789',
        is_active: true,
        created_at: new Date('2026-01-01'),
        updated_at: new Date('2026-01-02'),
        role: { role_name: 'UG_STUDENT' },
        internal_user: {
          matric_or_staff_id: '23004975',
          position: null,
          faculty: { faculty_name: 'Faculty of Computer Science and Information Technology' },
          department: { department_name: 'Department of Software Engineering' },
        },
        external_user: null,
      });

      const result = await service.getProfile('user-student-01');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { user_id: 'user-student-01' },
        include: service.profileInclude,
      });

      expect(result).toEqual({
        user_id: 'user-student-01',
        full_name: 'Goh Shu Hui',
        email: '23004975@siswa.um.edu.my',
        role: 'UG_STUDENT',
        contact_number: '0123456789',
        is_active: true,
        created_at: expect.any(Date),
        updated_at: expect.any(Date),
        faculty: 'Faculty of Computer Science and Information Technology',
        department: 'Department of Software Engineering',
        matric_or_staff_id: '23004975',
        position: null,
      });
    });

    it('UT-02-002: View profile information for an external user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-ext-01',
        full_name: 'Test External',
        email: 'external@gmail.com',
        contact_number: '01987654321',
        is_active: true,
        created_at: new Date('2026-01-01'),
        updated_at: new Date('2026-01-02'),
        role: { role_name: 'EXTERNAL_USER' },
        internal_user: null,
        external_user: { password_hash: 'hashed_pw' },
      });

      const result = await service.getProfile('user-ext-01');

      expect(result).toEqual({
        user_id: 'user-ext-01',
        full_name: 'Test External',
        email: 'external@gmail.com',
        role: 'EXTERNAL_USER',
        contact_number: '01987654321',
        is_active: true,
        created_at: expect.any(Date),
        updated_at: expect.any(Date),
        faculty: null,
        department: null,
        matric_or_staff_id: null,
        position: null,
      });
    });
  });

  // =========================================================================
  // Update Profile Tests
  // =========================================================================
  describe('Update Profile Information', () => {
    it('UT-02-003: Update profile contact number with valid numeric digits', async () => {
      prisma.user.update.mockResolvedValue({
        user_id: 'user-student-01',
        full_name: 'Goh Shu Hui',
        email: '23004975@siswa.um.edu.my',
        contact_number: '0123456789',
        is_active: true,
        created_at: new Date('2026-01-01'),
        updated_at: new Date('2026-01-03'),
        role: { role_name: 'UG_STUDENT' },
        internal_user: {
          matric_or_staff_id: '23004975',
          position: null,
          faculty: { faculty_name: 'Faculty of Computer Science and Information Technology' },
          department: { department_name: 'Department of Software Engineering' },
        },
      });

      const result = await service.updateProfile('user-student-01', {
        contact_number: '0123456789',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { user_id: 'user-student-01' },
        data: { contact_number: '0123456789' },
        include: service.profileInclude,
      });

      expect(result).toEqual({
        code: 'profile_updated',
        profile: expect.objectContaining({
          user_id: 'user-student-01',
          contact_number: '0123456789',
        }),
      });
    });

    it('UT-02-004: Update profile with an empty contact number', async () => {
      await expect(
        service.updateProfile('user-student-01', { contact_number: '' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateProfile('user-student-01', { contact_number: '' }),
      ).rejects.toMatchObject({
        response: { code: 'contact_number_required' },
      });

      await expect(
        service.updateProfile('user-student-01', { contact_number: '   ' }),
      ).rejects.toMatchObject({
        response: { code: 'contact_number_required' },
      });

      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('UT-02-005: Update profile with an invalid contact number format', async () => {
      // 1. Less than 9 digits (e.g. 012 - 3 digits)
      await expect(
        service.updateProfile('user-student-01', { contact_number: '012' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateProfile('user-student-01', { contact_number: '012' }),
      ).rejects.toMatchObject({
        response: { code: 'invalid_contact_number' },
      });

      // 2. More than 12 digits (e.g. 0123456789123456789 - 19 digits)
      await expect(
        service.updateProfile('user-student-01', { contact_number: '0123456789123456789' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateProfile('user-student-01', { contact_number: '0123456789123456789' }),
      ).rejects.toMatchObject({
        response: { code: 'invalid_contact_number' },
      });

      // 3. Non-numeric characters (e.g. 01234567a)
      await expect(
        service.updateProfile('user-student-01', { contact_number: '01234567a' }),
      ).rejects.toMatchObject({
        response: { code: 'invalid_contact_number' },
      });

      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
