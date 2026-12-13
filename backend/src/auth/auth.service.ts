import {
   Injectable,
   BadRequestException,
   UnauthorizedException,
   ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { getPersonas } from './personas.mock';
import { isPersonaLoginEnabled } from './uat-mode';
import { isUmEmail, resolveUmPosition, resolveUmRole } from './um-identity';
import { MockUmService } from '../mock-um/mock-um.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Marks a token as a password reset link, so it is never accepted as a login token (see JwtStrategy)
export const RESET_TOKEN_PURPOSE = 'password_reset';

// Emails are compared without regard to capitals: Test@Gmail.com and test@gmail.com are one account
const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Ties a reset link to the password at the time it was sent, so the link stops working once it has been used
const passwordFingerprint = (passwordHash: string) =>
   createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[!@#$%^&*])[A-Za-z0-9!@#$%^&*]{8,}$/;

function assertStrongPassword(password: string) {
   if (!PASSWORD_REGEX.test(password)) {
      throw new BadRequestException({
         code: 'password_validation',
         message:
            'Password must be at least 8 characters and include a number and special character.',
      });
   }
}

@Injectable()
export class AuthService {
   constructor(
      private prisma: PrismaService,
      private jwtService: JwtService,
      private mailerService: MailerService,
      private mockUmService: MockUmService
   ) {}

   // Register a new user
   async register(dto: RegisterDto) {
      const email = normalizeEmail(dto.email);
      if (!EMAIL_REGEX.test(email)) {
         throw new BadRequestException({ code: 'invalid_email' });
      }

      // A UM email (or one in the UM directory) belongs to a UM account: registering it as a public
      // account would take the address before its owner first logs in through UM login
      if (await this.isUmAccountEmail(email)) {
         throw new BadRequestException({ code: 'um_account_use_sso' });
      }

      assertStrongPassword(dto.password);

      if (dto.confirm_password && dto.password !== dto.confirm_password) {
         throw new BadRequestException({
            code: 'passwords_do_not_match',
            message: 'Passwords do not match.',
         });
      }

      // 1. Check if email exists
      const existing = await this.prisma.user.findUnique({
         where: { email },
      });

      if (existing) {
         throw new BadRequestException({ code: 'email_already_exists' });
      }

      // 2. Hash password
      const hashedPassword = await bcrypt.hash(dto.password, 10);

      // 3. Get EXTERNAL role
      const role = await this.prisma.role.findUnique({
         where: { role_name: 'EXTERNAL_USER' },
      });

      if (!role) {
         throw new BadRequestException({ code: 'role_not_found' });
      }

      // 4. Create user + external_user
      const user = await this.prisma.user.create({
         data: {
            full_name: dto.full_name,
            email,
            role_id: role.role_id,

            external_user: {
               create: {
                  password_hash: hashedPassword,
               },
            },
         },
      });

      return {
         code: 'register_success',
         user_id: user.user_id,
      };
   }

   // Login user and return JWT
   async login(rawEmail: string, password: string) {
      const email = normalizeEmail(rawEmail);
      if (!EMAIL_REGEX.test(email)) {
         throw new BadRequestException({ code: 'invalid_email' });
      }

      // 1. find user
      const user = await this.prisma.user.findUnique({
         where: { email },
         include: {
            external_user: true,
            role: true,
         },
      });

      if (!user) {
         throw new UnauthorizedException({ code: 'invalid_credentials' });
      }

      // 2. check password (external only)
      const isMatch = await bcrypt.compare(password, user.external_user?.password_hash || '');

      if (!isMatch) {
         throw new UnauthorizedException({ code: 'invalid_credentials' });
      }

      // 3. create JWT
      const token = this.issueLoginToken(user);

      return {
         access_token: token,
         user: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            role: user.role.role_name,
         },
      };
   }

   // Forgot password - send reset link via email
   async forgotPassword(rawEmail: string) {
      const email = normalizeEmail(rawEmail);

      // 1. Find user
      const user = await this.prisma.user.findUnique({
         where: { email },
         include: { external_user: true },
      });

      if (!user) {
         throw new BadRequestException({
            code: 'email_not_found',
         });
      }

      // UM accounts have no password to reset: they log in through UM login
      if (!user.external_user) {
         throw new BadRequestException({ code: 'um_account_use_sso' });
      }

      // 2. Generate reset token: marked as a reset link, and tied to the current password
      const resetToken = this.jwtService.sign(
         {
            user_id: user.user_id,
            purpose: RESET_TOKEN_PURPOSE,
            pwd: passwordFingerprint(user.external_user.password_hash),
         },
         {
            expiresIn: '15m',
         }
      );

      const defaultFrontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173')
         .split(',')[0]
         .trim();
      const resetUrl = `${defaultFrontendUrl}/reset-password/${resetToken}`;

      // 4. Send email
      await this.mailerService.sendMail({
         to: user.email,
         subject: 'LIMS Password Reset Request',
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 0.5px;">LIMS Password Reset</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${user.full_name}</strong>,</p>
                  <p style="font-size: 15px; margin: 20px 0;">
                     We received a request to reset the password for your LIMS account. Click the button below to set a new password:
                  </p>
                  <div style="margin: 25px 0; text-align: center;">
                     <a href="${resetUrl}" target="_blank" style="background-color: #0d47a1; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: bold; border-radius: 6px; display: inline-block; transition: background-color 0.2s;">
                        Reset Password
                     </a>
                  </div>
                  <p style="font-size: 14px; color: #e53935; font-weight: 600; margin-top: 20px;">
                     * Note: This password reset link will expire in 15 minutes.
                  </p>
                  <p style="font-size: 13px; color: #666666; margin-bottom: 0;">
                     If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
                  </p>
               </div>
               <div style="background-color: #f5f5f5; padding: 15px; text-align: center; border-top: 1px solid #e0e0e0; font-size: 12px; color: #777777;">
                  <p style="margin: 0;">This is an automated message from the Laboratory Information Management System (LIMS).</p>
                  <p style="margin: 5px 0 0 0;">Please do not reply directly to this email.</p>
               </div>
            </div>
         `,
      });

      return {
         code: 'reset_email_sent',
      };
   }

   // Reset password
   async resetPassword(token: string, newPassword: string) {
      // Same strength rule as register; checked before the token so the message is not hidden by the catch below
      assertStrongPassword(newPassword);

      const invalidLink = () => new BadRequestException({ code: 'invalid_or_expired_token' });

      // 1. verify token: it must be a reset link (not a login token), still in time
      let payload: { user_id?: string; purpose?: string; pwd?: string };
      try {
         payload = this.jwtService.verify(token);
      } catch {
         throw invalidLink();
      }
      if (payload?.purpose !== RESET_TOKEN_PURPOSE || !payload.user_id) {
         throw invalidLink();
      }

      // 2. the link only works while the password is still the one it was sent for, so it can be used once
      const externalUser = await this.prisma.externalUser.findUnique({
         where: { user_id: payload.user_id },
      });
      if (!externalUser || passwordFingerprint(externalUser.password_hash) !== payload.pwd) {
         throw invalidLink();
      }

      // 3. hash and save the new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await this.prisma.externalUser.update({
         where: {
            user_id: payload.user_id,
         },
         data: {
            password_hash: hashedPassword,
         },
      });

      return {
         code: 'password_reset_success',
      };
   }

   // The faculty and department ids for a UM directory entry, matched by name (any capitals);
   // a missing faculty is taken from the department. Shared by Google login and persona login.
   private async findFacultyAndDepartment(facultyName?: string, departmentName?: string) {
      let facultyId: string | null = null;
      let departmentId: string | null = null;

      if (facultyName) {
         const faculty = await this.prisma.faculty.findFirst({
            where: { faculty_name: { equals: facultyName, mode: 'insensitive' } },
         });
         facultyId = faculty?.faculty_id ?? null;
      }

      if (departmentName) {
         const department = await this.prisma.department.findFirst({
            where: { department_name: { equals: departmentName, mode: 'insensitive' } },
         });
         departmentId = department?.department_id ?? null;
         if (!facultyId && department?.faculty_id) {
            facultyId = department.faculty_id;
         }
      }

      return { facultyId, departmentId };
   }

   // UM student / staff addresses, and anyone in the UM directory (test users and admins included)
   private async isUmAccountEmail(email: string) {
      return isUmEmail(email) || !!(await this.mockUmService.getUserByEmail(email));
   }

   // SSO login for UM user
   async googleLogin(req: any, res: any) {
      const rawUrls = process.env.FRONTEND_URL || 'http://localhost:5173';
      const allowedOrigins = rawUrls.split(',').map((url) => url.trim());
      const host = req.headers?.host || '';
      let frontendUrl = allowedOrigins[0];

      if (host) {
         const hostname = host.split(':')[0];
         const isIP = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(hostname);
         if (hostname === 'localhost' || hostname === '127.0.0.1') {
            frontendUrl = 'http://localhost:5173';
         } else if (isIP) {
            frontendUrl = `http://${hostname}:5173`;
         } else {
            const matched = allowedOrigins.find((o) => {
               try {
                  return new URL(o).hostname.includes(hostname);
               } catch {
                  return false;
               }
            });
            if (matched) frontendUrl = matched;
         }
      }

      if (!req.user) {
         return res.redirect(`${frontendUrl}/login?error=sso_login_failed`);
      }

      if (!req.user.isAllowedLogin) {
         return res.redirect(`${frontendUrl}/login?error=not_um_user`);
      }

      const email = normalizeEmail(req.user.email);

      // Check external UM user directory (the configured admin emails are in it too)
      const umUser = await this.mockUmService.getUserByEmail(email);

      // If user is not in the UM directory, block login
      if (!umUser) {
         return res.redirect(`${frontendUrl}/login?error=not_registered_um_user`);
      }

      // If user exists in UM directory but is inactive/withdrawn/resigned, block login
      if (!umUser.is_active) {
         return res.redirect(`${frontendUrl}/login?error=inactive_um_user`);
      }

      // 1. Check if user exists in database
      let user = await this.prisma.user.findUnique({
         where: { email },
         include: {
            role: true,
            internal_user: true,
         },
      });

      // If user account is deactivated in LIMS database
      if (user && !user.is_active) {
         return res.redirect(`${frontendUrl}/login?error=account_deactivated`);
      }

      // 2. first login → create internal user
      if (!user) {
         const roleName = resolveUmRole(email, umUser);
         const role = await this.prisma.role.findUnique({
            where: {
               role_name: roleName,
            },
         });

         if (!role) {
            return res.redirect(`${frontendUrl}/login?error=role_not_found`);
         }

         const { facultyId, departmentId } = await this.findFacultyAndDepartment(
            umUser.faculty_name,
            umUser.department_name
         );

         user = await this.prisma.user.create({
            data: {
               email,
               full_name: req.user.full_name || umUser.full_name || 'UM User',
               role_id: role.role_id,
               internal_user: {
                  create: {
                     matric_or_staff_id: umUser.matric_or_staff_id,
                     position: resolveUmPosition(roleName, umUser.position),
                     department_id: departmentId,
                     faculty_id: facultyId,
                  },
               },
            },
            include: {
               role: true,
               internal_user: true,
            },
         });
      } else if (user.internal_user) {
         // Subsequent login: fill in a missing faculty/dept/matric ID from the UM directory
         let syncFacultyId = user.internal_user.faculty_id;
         let syncDeptId = user.internal_user.department_id;

         if (!syncFacultyId || !syncDeptId) {
            const found = await this.findFacultyAndDepartment(
               umUser.faculty_name,
               umUser.department_name
            );
            syncFacultyId = syncFacultyId || found.facultyId;
            syncDeptId = syncDeptId || found.departmentId;
         }

         // A supervisor named in a credit application before they were in the UM directory is saved
         // with their email as the staff ID (see CreditApplicationService); replace it with the real one
         const isMatricPlaceholder =
            !user.internal_user.matric_or_staff_id ||
            user.internal_user.matric_or_staff_id.includes('@');
         const updatedMatricId =
            isMatricPlaceholder && umUser.matric_or_staff_id
               ? umUser.matric_or_staff_id
               : user.internal_user.matric_or_staff_id;

         await this.prisma.internalUser
            .update({
               where: { user_id: user.user_id },
               data: {
                  matric_or_staff_id: updatedMatricId,
                  faculty_id: syncFacultyId,
                  department_id: syncDeptId,
               },
            })
            .catch(() => null);

         // Staff who now hold a management position (HOD, Dean, ...) move up to PTJ_ADMIN
         if (resolveUmRole(email, umUser) === 'PTJ_ADMIN' && user.role.role_name === 'STAFF') {
            const ptjRole = await this.prisma.role.findUnique({
               where: { role_name: 'PTJ_ADMIN' },
            });
            if (ptjRole) {
               await this.prisma.user
                  .update({
                     where: { user_id: user.user_id },
                     data: { role_id: ptjRole.role_id },
                  })
                  .catch(() => null);
               user.role = ptjRole;
            }
         }
      }

      // 3. generate JWT
      const token = this.issueLoginToken(user);

      // 4. redirect to frontend (a waiting equipment check-in is kept in the browser, not passed here)
      return res.redirect(`${frontendUrl}/sso-success?token=${encodeURIComponent(token)}`);
   }

   // Persona login: for rapid local multi-persona testing, and for stakeholders during UAT (UAT_MODE=true)
   async personaLogin(personaId: string) {
      if (!isPersonaLoginEnabled()) {
         throw new ForbiddenException({
            code: 'persona_login_disabled',
            message: 'Persona login is only available in development or UAT mode',
         });
      }

      const personas = getPersonas();
      const persona = personas.find((p) => p.persona_id === personaId);

      if (!persona) {
         throw new BadRequestException({
            code: 'persona_not_found',
            message: `Persona "${personaId}" not found`,
         });
      }

      // 1. Find role
      const role = await this.prisma.role.findUnique({
         where: { role_name: persona.role },
      });

      if (!role) {
         throw new BadRequestException({
            code: 'role_not_found',
            message: `Role "${persona.role}" not found in database`,
         });
      }

      // 2. Lookup faculty and department (undefined leaves an existing value unchanged on update)
      const found = await this.findFacultyAndDepartment(
         persona.faculty_name,
         persona.department_name
      );
      const facultyId = found.facultyId ?? undefined;
      const departmentId = found.departmentId ?? undefined;

      // 3. Create the user, or bring an existing one in line with the persona's latest details
      const profile = {
         matric_or_staff_id: persona.matric_or_staff_id,
         position: resolveUmPosition(persona.role, persona.position),
         faculty_id: facultyId,
         department_id: departmentId,
      };
      const user = await this.prisma.user.upsert({
         where: { email: persona.email },
         create: {
            email: persona.email,
            full_name: persona.full_name,
            role_id: role.role_id,
            internal_user: { create: profile },
         },
         update: {
            full_name: persona.full_name,
            role_id: role.role_id,
            internal_user: { upsert: { create: profile, update: profile } },
         },
         include: { role: true },
      });

      // 4. Generate JWT
      const token = this.issueLoginToken(user);

      return {
         access_token: token,
         user: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            role: user.role.role_name,
            faculty_id: facultyId,
            department_id: departmentId,
         },
      };
   }

   // One place that signs login tokens, so every login method puts the same fields in the token
   private issueLoginToken(user: { user_id: string; role: { role_name: string } }) {
      return this.jwtService.sign({
         user_id: user.user_id,
         role: user.role.role_name,
      });
   }

   getPersonas() {
      if (!isPersonaLoginEnabled()) {
         throw new ForbiddenException({
            code: 'persona_login_disabled',
            message: 'Personas are only available in development or UAT mode',
         });
      }
      return getPersonas();
   }
}
