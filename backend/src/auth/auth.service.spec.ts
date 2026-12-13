import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { MockUmService } from '../mock-um/mock-um.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { createValidationPipe } from '../common/validation/validation.pipe';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/auth-requests.dto';
import { getAdminEmailConfig } from './admin-emails.config';

const validationPipe = createValidationPipe();

// same fingerprint AuthService puts in a reset link, so a test can build a valid one
const fingerprint = (hash: string) => createHash('sha256').update(hash).digest('hex').slice(0, 16);

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$10$mockedHashedPassword'),
  compare: jest.fn().mockImplementation(async (plain: string) => plain === 'Password123!'),
}));

describe('AuthService - Module 1: Authentication Module', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;
  let mailerService: any;
  let mockUmService: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
      },
      role: {
        findUnique: jest.fn(),
      },
      faculty: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      department: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      internalUser: {
        update: jest.fn().mockResolvedValue({}),
      },
      externalUser: {
        update: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
      },
    };

    jwtService = {
      sign: jest.fn().mockReturnValue('mocked-jwt-token'),
      verify: jest.fn(),
    };

    mailerService = {
      sendMail: jest.fn().mockResolvedValue(true),
    };

    mockUmService = {
      getUserByEmail: jest.fn().mockResolvedValue(null),
      getStaffList: jest.fn().mockReturnValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: MailerService, useValue: mailerService },
        { provide: MockUmService, useValue: mockUmService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should have AuthService defined', () => {
    expect(service).toBeDefined();
  });

  // =========================================================================
  // 1. Account Registration (UT-01-001 to UT-01-006)
  // =========================================================================
  describe('Account Registration', () => {
    it('UT-01-001: Successful registration of a new external user account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findUnique.mockResolvedValue({ role_id: 'role-ext-01', role_name: 'EXTERNAL_USER' });
      prisma.user.create.mockResolvedValue({
        user_id: 'user-001',
        full_name: 'Test External',
        email: 'external@gmail.com',
      });

      const result = await service.register({
        full_name: 'Test External',
        email: 'external@gmail.com',
        password: 'Password123!',
        confirm_password: 'Password123!',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'external@gmail.com' } });
      expect(prisma.user.create).toHaveBeenCalled();
      expect(result).toEqual({
        code: 'register_success',
        user_id: 'user-001',
      });
    });

    it('UT-01-002: Register with an already registered email address', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'existing-user-id',
        email: 'external@gmail.com',
      });

      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123!',
          confirm_password: 'Password123!',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123!',
          confirm_password: 'Password123!',
        }),
      ).rejects.toMatchObject({
        response: { code: 'email_already_exists' },
      });
    });

    // empty required fields are rejected by RegisterDto in the global validation pipe
    it('UT-01-003: Register with an empty required field', async () => {
      await expect(
        validationPipe.transform(
          { full_name: 'Test External', email: 'external@gmail.com', password: '' },
          { type: 'body', metatype: RegisterDto },
        ),
      ).rejects.toMatchObject({
        response: { code: 'validation_failed', fields: ['password'] },
      });
    });

    it('UT-01-004: Register with an invalid email', async () => {
      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external.com',
          password: 'Password123!',
          confirm_password: 'Password123!',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external.com',
          password: 'Password123!',
          confirm_password: 'Password123!',
        }),
      ).rejects.toMatchObject({
        response: { code: 'invalid_email' },
      });
    });

    it('UT-01-005: Register with a password that does not meet the password requirements', async () => {
      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123', // missing special character
          confirm_password: 'Password123',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123',
          confirm_password: 'Password123',
        }),
      ).rejects.toMatchObject({
        response: { code: 'password_validation' },
      });
    });

    it('UT-01-006: Register with the mismatched password and confirm password', async () => {
      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123!',
          confirm_password: 'Password456!',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.register({
          full_name: 'Test External',
          email: 'external@gmail.com',
          password: 'Password123!',
          confirm_password: 'Password456!',
        }),
      ).rejects.toMatchObject({
        response: { code: 'passwords_do_not_match' },
      });
    });

    it('Refuses to register a UM student or staff email: those accounts use UM login', async () => {
      for (const email of ['ali@um.edu.my', '22010001@siswa.um.edu.my']) {
        await expect(
          service.register({ full_name: 'Someone', email, password: 'Password123!', confirm_password: 'Password123!' }),
        ).rejects.toMatchObject({ response: { code: 'um_account_use_sso' } });
      }
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('Refuses to register an email from the UM directory (test users and admins)', async () => {
      mockUmService.getUserByEmail.mockResolvedValue({ email: 'fyplims123+hod.physics@gmail.com' });

      await expect(
        service.register({
          full_name: 'Someone',
          email: 'fyplims123+hod.physics@gmail.com',
          password: 'Password123!',
          confirm_password: 'Password123!',
        }),
      ).rejects.toMatchObject({ response: { code: 'um_account_use_sso' } });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('Saves the email in small letters, so capitals never make a second account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findUnique.mockResolvedValue({ role_id: 'role-ext-01', role_name: 'EXTERNAL_USER' });
      prisma.user.create.mockResolvedValue({ user_id: 'user-002' });

      await service.register({
        full_name: 'Test External',
        email: 'External@Gmail.com',
        password: 'Password123!',
        confirm_password: 'Password123!',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'external@gmail.com' } });
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ email: 'external@gmail.com' }) }),
      );
    });
  });

  // =========================================================================
  // 2. External User Login (UT-01-007 to UT-01-011)
  // =========================================================================
  describe('External User Login', () => {
    it('UT-01-007: Successful login with valid external user credentials', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-001',
        full_name: 'Test External',
        email: 'external@gmail.com',
        role: { role_name: 'EXTERNAL_USER' },
        external_user: { password_hash: '$2b$10$mockedHashedPassword' },
      });

      const result = await service.login('external@gmail.com', 'Password123!');

      expect(result).toEqual({
        access_token: 'mocked-jwt-token',
        user: {
          user_id: 'user-001',
          full_name: 'Test External',
          email: 'external@gmail.com',
          role: 'EXTERNAL_USER',
        },
      });
    });

    it('Logs in whatever capitals the email is typed with', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-001',
        full_name: 'Test External',
        email: 'external@gmail.com',
        role: { role_name: 'EXTERNAL_USER' },
        external_user: { password_hash: '$2b$10$mockedHashedPassword' },
      });

      const result = await service.login('External@Gmail.com', 'Password123!');

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'external@gmail.com' } }),
      );
      expect(result.access_token).toBe('mocked-jwt-token');
    });

    it('UT-01-008: Login with incorrect external user credentials', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-001',
        full_name: 'Test External',
        email: 'external@gmail.com',
        role: { role_name: 'EXTERNAL_USER' },
        external_user: { password_hash: '$2b$10$mockedHashedPassword' },
      });

      await expect(
        service.login('external@gmail.com', 'WrongPassword123!'),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        service.login('external@gmail.com', 'WrongPassword123!'),
      ).rejects.toMatchObject({
        response: { code: 'invalid_credentials' },
      });
    });

    it('UT-01-009: Login with an unregistered email address', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login('unregistered@gmail.com', 'Password123!'),
      ).rejects.toThrow(UnauthorizedException);

      await expect(
        service.login('unregistered@gmail.com', 'Password123!'),
      ).rejects.toMatchObject({
        response: { code: 'invalid_credentials' },
      });
    });

    // empty required fields are rejected by LoginDto in the global validation pipe
    it('UT-01-010: Login with an empty required field', async () => {
      await expect(
        validationPipe.transform(
          { email: 'external@gmail.com', password: '' },
          { type: 'body', metatype: LoginDto },
        ),
      ).rejects.toMatchObject({
        response: { code: 'validation_failed', fields: ['password'] },
      });
    });

    it('UT-01-011: Login with an invalid email address', async () => {
      await expect(
        service.login('external.com', 'Password123!'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.login('external.com', 'Password123!'),
      ).rejects.toMatchObject({
        response: { code: 'invalid_email' },
      });
    });
  });

  // =========================================================================
  // 3. Password Recovery (UT-01-012 to UT-01-015)
  // =========================================================================
  describe('Password Recovery', () => {
    it('UT-01-012: Password reset link request for a registered external user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-001',
        full_name: 'Test External',
        email: 'external@gmail.com',
        external_user: { password_hash: 'current-hash' },
      });

      const result = await service.forgotPassword('external@gmail.com');

      // the link is marked as a reset link and tied to the current password
      expect(jwtService.sign).toHaveBeenCalledWith(
        { user_id: 'user-001', purpose: 'password_reset', pwd: fingerprint('current-hash') },
        { expiresIn: '15m' },
      );
      expect(mailerService.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'external@gmail.com',
          subject: 'LIMS Password Reset Request',
        }),
      );
      expect(result).toEqual({ code: 'reset_email_sent' });
    });

    it('UT-01-013: Password reset link request for an unregistered external user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.forgotPassword('unregistered@gmail.com'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.forgotPassword('unregistered@gmail.com'),
      ).rejects.toMatchObject({
        response: { code: 'email_not_found' },
      });
      expect(mailerService.sendMail).not.toHaveBeenCalled();
    });

    it('UT-01-014: Setting a new password using a valid, active reset link', async () => {
      jwtService.verify.mockReturnValue({
        user_id: 'user-001',
        purpose: 'password_reset',
        pwd: fingerprint('current-hash'),
      });
      prisma.externalUser.findUnique.mockResolvedValue({ user_id: 'user-001', password_hash: 'current-hash' });
      prisma.externalUser.update.mockResolvedValue({ user_id: 'user-001' });

      const result = await service.resetPassword('valid-active-token', 'NewPassword123!');

      expect(jwtService.verify).toHaveBeenCalledWith('valid-active-token');
      expect(prisma.externalUser.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { user_id: 'user-001' },
        }),
      );
      expect(result).toEqual({ code: 'password_reset_success' });
    });

    it('UT-01-015: Setting a new password using an expired reset link', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('jwt expired');
      });

      await expect(
        service.resetPassword('expired-token', 'NewPassword123!'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.resetPassword('expired-token', 'NewPassword123!'),
      ).rejects.toMatchObject({
        response: { code: 'invalid_or_expired_token' },
      });
      expect(prisma.externalUser.update).not.toHaveBeenCalled();
    });

    it('Setting a weak new password is refused before the reset link is checked', async () => {
      await expect(service.resetPassword('valid-active-token', 'weakpass')).rejects.toMatchObject({
        response: { code: 'password_validation' },
      });
      expect(jwtService.verify).not.toHaveBeenCalled();
      expect(prisma.externalUser.update).not.toHaveBeenCalled();
    });

    it('A login token is not accepted as a password reset link', async () => {
      jwtService.verify.mockReturnValue({ user_id: 'user-001', role: 'EXTERNAL_USER' });

      await expect(service.resetPassword('login-token', 'NewPassword123!')).rejects.toMatchObject({
        response: { code: 'invalid_or_expired_token' },
      });
      expect(prisma.externalUser.update).not.toHaveBeenCalled();
    });

    it('A reset link stops working once the password has been changed with it', async () => {
      jwtService.verify.mockReturnValue({
        user_id: 'user-001',
        purpose: 'password_reset',
        pwd: fingerprint('old-hash'),
      });
      prisma.externalUser.findUnique.mockResolvedValue({ user_id: 'user-001', password_hash: 'new-hash' });

      await expect(service.resetPassword('used-token', 'NewPassword123!')).rejects.toMatchObject({
        response: { code: 'invalid_or_expired_token' },
      });
      expect(prisma.externalUser.update).not.toHaveBeenCalled();
    });

    it('A UM account cannot ask for a password reset link: it logs in through UM login', async () => {
      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-um',
        email: 'ali@um.edu.my',
        external_user: null,
      });

      await expect(service.forgotPassword('ali@um.edu.my')).rejects.toMatchObject({
        response: { code: 'um_account_use_sso' },
      });
      expect(mailerService.sendMail).not.toHaveBeenCalled();
    });

    it('Looks up the reset email without regard to capitals', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.forgotPassword('External@Gmail.com')).rejects.toBeDefined();
      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'external@gmail.com' } }),
      );
    });
  });

  // =========================================================================
  // 4. Single Sign-On (SSO) for UM Users (UT-01-016 to UT-01-018)
  // =========================================================================
  describe('Single Sign-On (SSO) for UM Users', () => {
    it('UT-01-016: First-time login via Single Sign-On (SSO) for a UM user', async () => {
      const req: any = {
        user: {
          email: '23004975@siswa.um.edu.my',
          full_name: 'Goh Shu Hui',
          isAllowedLogin: true,
        },
        headers: { host: 'localhost:3000' },
      };

      const res: any = {
        redirect: jest.fn(),
      };

      mockUmService.getUserByEmail.mockResolvedValue({
        matric_or_staff_id: '23004975',
        full_name: 'Goh Shu Hui',
        email: '23004975@siswa.um.edu.my',
        user_category: 'UG_STUDENT',
        faculty_name: 'Faculty of Computer Science and Information Technology',
        department_name: 'Department of Software Engineering',
        is_active: true,
      });

      prisma.user.findUnique.mockResolvedValue(null); // First-time login
      prisma.role.findUnique.mockResolvedValue({ role_id: 'role-ug', role_name: 'UG_STUDENT' });
      prisma.faculty.findFirst.mockResolvedValue({ faculty_id: 'fac-csit' });
      prisma.department.findFirst.mockResolvedValue({ department_id: 'dept-se', faculty_id: 'fac-csit' });
      prisma.user.create.mockResolvedValue({
        user_id: 'user-shuhui',
        email: '23004975@siswa.um.edu.my',
        role: { role_name: 'UG_STUDENT' },
        internal_user: {
          matric_or_staff_id: '23004975',
          faculty_id: 'fac-csit',
          department_id: 'dept-se',
        },
      });

      await service.googleLogin(req, res);

      expect(prisma.user.create).toHaveBeenCalled();
      expect(jwtService.sign).toHaveBeenCalledWith({
        user_id: 'user-shuhui',
        role: 'UG_STUDENT',
      });
      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining('/sso-success?token=mocked-jwt-token'),
      );
    });

    it('First Google login of the Super Admin takes its staff ID from the UM directory, with no position', async () => {
      const superAdminEmail = getAdminEmailConfig().superAdminEmail;
      const req: any = {
        user: { email: superAdminEmail.toUpperCase(), full_name: 'LIMS Super Admin', isAllowedLogin: true },
        headers: { host: 'localhost:3000' },
      };
      const res: any = { redirect: jest.fn() };

      mockUmService.getUserByEmail.mockResolvedValue({
        matric_or_staff_id: 'SUPER001',
        full_name: 'LIMS Super Admin',
        email: superAdminEmail,
        user_category: 'STAFF',
        faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
        department_name: 'Department of Research Development',
        is_active: true,
      });
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findUnique.mockResolvedValue({ role_id: 'role-super', role_name: 'SUPER_ADMIN' });
      prisma.faculty.findFirst.mockResolvedValue({ faculty_id: 'fac-dvc' });
      prisma.department.findFirst.mockResolvedValue({ department_id: 'dept-rd', faculty_id: 'fac-dvc' });
      prisma.user.create.mockResolvedValue({ user_id: 'user-super', role: { role_name: 'SUPER_ADMIN' } });

      await service.googleLogin(req, res);

      expect(mockUmService.getUserByEmail).toHaveBeenCalledWith(superAdminEmail.toLowerCase());
      expect(prisma.role.findUnique).toHaveBeenCalledWith({ where: { role_name: 'SUPER_ADMIN' } });
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            internal_user: {
              create: {
                matric_or_staff_id: 'SUPER001',
                position: null,
                department_id: 'dept-rd',
                faculty_id: 'fac-dvc',
              },
            },
          }),
        }),
      );
    });

    it('UT-01-017: An existing UM user login again', async () => {
      const req: any = {
        user: {
          email: '23004975@siswa.um.edu.my',
          full_name: 'Goh Shu Hui',
          isAllowedLogin: true,
        },
        headers: { host: 'localhost:3000' },
      };

      const res: any = {
        redirect: jest.fn(),
      };

      mockUmService.getUserByEmail.mockResolvedValue({
        matric_or_staff_id: '23004975',
        full_name: 'Goh Shu Hui',
        email: '23004975@siswa.um.edu.my',
        user_category: 'UG_STUDENT',
        faculty_name: 'Faculty of Computer Science and Information Technology',
        department_name: 'Department of Software Engineering',
        is_active: true,
      });

      prisma.user.findUnique.mockResolvedValue({
        user_id: 'user-shuhui',
        email: '23004975@siswa.um.edu.my',
        is_active: true,
        role: { role_name: 'UG_STUDENT' },
        internal_user: {
          matric_or_staff_id: '23004975',
          faculty_id: 'fac-csit',
          department_id: 'dept-se',
        },
      });

      await service.googleLogin(req, res);

      // Must NOT create a duplicate user record
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining('/sso-success?token=mocked-jwt-token'),
      );
    });

    it('UT-01-018: An external user attempts to login through Google SSO', async () => {
      const req: any = {
        user: {
          email: 'notUMmail@gmail.com',
          full_name: 'External Person',
          isAllowedLogin: false, // Rejected by GoogleStrategy as non-UM account
        },
        headers: { host: 'localhost:3000' },
      };

      const res: any = {
        redirect: jest.fn(),
      };

      await service.googleLogin(req, res);

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining('/login?error=not_um_user'),
      );
    });
  });

  // =========================================================================
  // Persona login: development and UAT mode
  // =========================================================================
  describe('Persona login (development / UAT mode)', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalUatMode = process.env.UAT_MODE;

    afterEach(() => {
      process.env.NODE_ENV = originalNodeEnv;
      if (originalUatMode === undefined) delete process.env.UAT_MODE;
      else process.env.UAT_MODE = originalUatMode;
    });

    const mockPersonaUser = () => {
      prisma.role.findUnique.mockResolvedValue({ role_id: 1, role_name: 'UG_STUDENT' });
      prisma.user.upsert.mockResolvedValue({
        user_id: 'u-1',
        full_name: 'Ali',
        email: 'ali@example.com',
        role: { role_name: 'UG_STUDENT' },
      });
    };

    it('blocks persona login and the persona list in production without UAT mode', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.UAT_MODE;

      await expect(service.personaLogin('sci-ug-student')).rejects.toMatchObject({
        response: { code: 'persona_login_disabled' },
      });
      expect(() => service.getPersonas()).toThrow();
      expect(prisma.user.upsert).not.toHaveBeenCalled();
    });

    it('allows persona login and the persona list in production when UAT_MODE=true', async () => {
      process.env.NODE_ENV = 'production';
      process.env.UAT_MODE = 'true';
      mockPersonaUser();

      const result = await service.personaLogin('sci-ug-student');

      expect(result.access_token).toBe('mocked-jwt-token');
      expect(service.getPersonas().length).toBeGreaterThan(0);
    });

    it('keeps persona login blocked in production when UAT_MODE is anything but true', async () => {
      process.env.NODE_ENV = 'production';
      process.env.UAT_MODE = 'false';

      await expect(service.personaLogin('sci-ug-student')).rejects.toMatchObject({
        response: { code: 'persona_login_disabled' },
      });
    });

    it('allows persona login in development without UAT mode', async () => {
      process.env.NODE_ENV = 'development';
      delete process.env.UAT_MODE;
      mockPersonaUser();

      const result = await service.personaLogin('sci-ug-student');

      expect(result.access_token).toBe('mocked-jwt-token');
    });

    it('creates the persona user, or updates it and its profile, in one upsert', async () => {
      process.env.NODE_ENV = 'development';
      mockPersonaUser();

      await service.personaLogin('sci-ug-student');

      const args = prisma.user.upsert.mock.calls[0][0];
      expect(args.where).toEqual({ email: expect.stringContaining('ug.sci.phys') });
      expect(args.create.internal_user.create).toMatchObject({ matric_or_staff_id: '22010001', position: null });
      expect(args.update.internal_user.upsert.update).toEqual(args.update.internal_user.upsert.create);
      expect(jwtService.sign).toHaveBeenCalledWith({ user_id: 'u-1', role: 'UG_STUDENT' });
    });
  });

  // =========================================================================
  // UM login redirect: only the token goes back to the frontend
  // =========================================================================
  it('UM login sends only the token back, even when a state comes back from Google', async () => {
    const req: any = {
      user: { email: 'existing@siswa.um.edu.my', full_name: 'Existing', isAllowedLogin: true },
      headers: { host: 'localhost:3000' },
      query: { state: 'x&token=attacker' },
    };
    const res: any = { redirect: jest.fn() };
    mockUmService.getUserByEmail.mockResolvedValue({
      matric_or_staff_id: '1',
      full_name: 'Existing',
      email: 'existing@siswa.um.edu.my',
      user_category: 'UG_STUDENT',
      is_active: true,
    });
    prisma.user.findUnique.mockResolvedValue({
      user_id: 'user-x',
      is_active: true,
      role: { role_name: 'UG_STUDENT' },
      internal_user: { faculty_id: 'f', department_id: 'd' },
    });

    await service.googleLogin(req, res);

    expect(res.redirect).toHaveBeenCalledWith('http://localhost:5173/sso-success?token=mocked-jwt-token');
  });
});
