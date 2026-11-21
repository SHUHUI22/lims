import { Injectable, BadRequestException, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { getAdminSeedConfig } from './admin-sso.config';
import { getDevPersonas } from './dev-personas.mock';
import { MockUmService } from '../mock-um/mock-um.service';

@Injectable()
export class AuthService {
   constructor(
      private prisma: PrismaService,
      private jwtService: JwtService,
      private mailerService: MailerService,
      private mockUmService: MockUmService,
   ) {}

   // Register a new user
   async register(dto: RegisterDto) {
      if (!dto.full_name || !dto.email || !dto.password) {
         throw new BadRequestException({ code: 'required_field_missing' });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(dto.email)) {
         throw new BadRequestException({ code: 'invalid_email' });
      }

      const passwordRegex = /^(?=.*[0-9])(?=.*[!@#$%^&*])[A-Za-z0-9!@#$%^&*]{8,}$/;
      if (!passwordRegex.test(dto.password)) {
         throw new BadRequestException({
            code: 'password_validation',
            message: 'Password must be at least 8 characters and include a number and special character.',
         });
      }

      if (dto.confirm_password && dto.password !== dto.confirm_password) {
         throw new BadRequestException({
            code: 'passwords_do_not_match',
            message: 'Passwords do not match.',
         });
      }

      // 1. Check if email exists
      const existing = await this.prisma.user.findUnique({
         where: { email: dto.email },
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
            email: dto.email,
            contact_number: dto.contact_number,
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
   async login(email: string, password: string) {
      if (!email || !password) {
         throw new BadRequestException({ code: 'required_field_missing' });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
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
      const token = this.jwtService.sign({
         user_id: user.user_id,
         role: user.role.role_name,
      });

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
   async forgotPassword(email: string) {
      // 1. Find user
      const user = await this.prisma.user.findUnique({
         where: { email },
      });

      if (!user) {
         throw new BadRequestException({
            code: 'email_not_found',
         });
      }

      // 2. Generate reset token
      const resetToken = this.jwtService.sign(
         {
            user_id: user.user_id,
         },
         {
            expiresIn: '15m',
         }
      );

      const defaultFrontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim();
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
      try {
         // 1. verify token
         const verifiedToken = token?.trim();

         if (!verifiedToken) {
            throw new BadRequestException({
               code: 'invalid_or_expired_token',
            });
         }

         const payload = this.jwtService.verify(verifiedToken);

         // 2. hash new password
         const hashedPassword = await bcrypt.hash(newPassword, 10);

         // 3. update password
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
      } catch {
         throw new BadRequestException({
            code: 'invalid_or_expired_token',
         });
      }
   }

   // SSO login for UM user
   async googleLogin(req: any, res: any) {
      const rawUrls = process.env.FRONTEND_URL || 'http://localhost:5173';
      const allowedOrigins = rawUrls.split(',').map(url => url.trim());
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
            const matched = allowedOrigins.find(o => {
               try {
                  return new URL(o).hostname.includes(hostname);
               } catch { return false; }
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

      const email = req.user.email.toLowerCase().trim();
      const adminSeedConfig = getAdminSeedConfig();
      const isSuperAdminEmail = email === adminSeedConfig.superAdminEmail.toLowerCase();
      const isLabAdmin1Email = email === adminSeedConfig.labAdminEmail.toLowerCase();
      const isLabAdmin2Email = email === adminSeedConfig.labAdmin2Email.toLowerCase();
      const isAdminSeed = isSuperAdminEmail || isLabAdmin1Email || isLabAdmin2Email;


      // Check external UM user directory
      const umUser = this.mockUmService.getUserByEmail(email);

      // If user is neither in the UM directory nor a configured test admin email, block login
      if (!umUser && !isAdminSeed) {
         return res.redirect(`${frontendUrl}/login?error=not_registered_um_user`);
      }

      // If user exists in UM directory but is inactive/withdrawn/resigned, block login
      if (umUser && !umUser.is_active) {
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
         let roleName = 'STAFF';
         let matricOrStaffId = email;
         let positionTitle: string | null = null;
         let targetFacultyName = '';
         let targetDeptName: string | undefined = undefined;

         if (isSuperAdminEmail) {
            roleName = 'SUPER_ADMIN';
            matricOrStaffId = 'SUPER001';
            positionTitle = null;
         } else if (isLabAdmin1Email) {
            roleName = 'LAB_ADMIN';
            matricOrStaffId = 'LAB001';
            positionTitle = null;
         } else if (isLabAdmin2Email) {
            roleName = 'LAB_ADMIN';
            matricOrStaffId = 'LAB002';
            positionTitle = null;
         } else if (umUser) {
            const isPtjAdminPosition = !!umUser.position_code && umUser.position_code !== 'STAFF';
            roleName = isPtjAdminPosition ? 'PTJ_ADMIN' : umUser.user_category;
            matricOrStaffId = umUser.matric_or_staff_id;
            positionTitle = umUser.position || (roleName.includes('STUDENT') ? null : 'Staff');
         }

         if (umUser) {
            targetFacultyName = umUser.faculty_name;
            targetDeptName = umUser.department_name;
         }



         const role = await this.prisma.role.findUnique({
            where: {
               role_name: roleName,
            },
         });

         if (!role) {
            return res.redirect(`${frontendUrl}/login?error=role_not_found`);
         }

         // Lookup faculty and department
         let facultyId: string | null = null;
         let departmentId: string | null = null;

         if (targetFacultyName) {
            const faculty = await this.prisma.faculty.findFirst({
               where: { faculty_name: { equals: targetFacultyName, mode: 'insensitive' } },
            });
            facultyId = faculty?.faculty_id || null;
         }

         if (targetDeptName) {
            const dept = await this.prisma.department.findFirst({
               where: { department_name: { equals: targetDeptName, mode: 'insensitive' } },
            });
            departmentId = dept?.department_id || null;
            if (!facultyId && dept?.faculty_id) {
               facultyId = dept.faculty_id;
            }
         }



         user = await this.prisma.user.create({
            data: {
               email,
               full_name: req.user.full_name || umUser?.full_name || 'UM User',
               role_id: role.role_id,
               internal_user: {
                  create: {
                     matric_or_staff_id: matricOrStaffId,
                     position: positionTitle,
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
      } else if (umUser && user.internal_user) {
         // Subsequent login: sync faculty/dept/matric ID from UM directory if needed
         let syncFacultyId = user.internal_user.faculty_id;
         let syncDeptId = user.internal_user.department_id;

         if (!syncFacultyId && umUser.faculty_name) {
            const faculty = await this.prisma.faculty.findFirst({
               where: { faculty_name: { equals: umUser.faculty_name, mode: 'insensitive' } },
            });
            if (faculty) syncFacultyId = faculty.faculty_id;
         }

         if (!syncDeptId && umUser.department_name) {
            const dept = await this.prisma.department.findFirst({
               where: { department_name: { equals: umUser.department_name, mode: 'insensitive' } },
            });
            if (dept) syncDeptId = dept.department_id;
         }

         const isMatricPlaceholder =
            !user.internal_user.matric_or_staff_id ||
            user.internal_user.matric_or_staff_id.includes('@') ||
            user.internal_user.matric_or_staff_id.startsWith('STF_');
         const updatedMatricId = isMatricPlaceholder && umUser.matric_or_staff_id
            ? umUser.matric_or_staff_id
            : user.internal_user.matric_or_staff_id;

         await this.prisma.internalUser.update({
            where: { user_id: user.user_id },
            data: {
               matric_or_staff_id: updatedMatricId,
               faculty_id: syncFacultyId,
               department_id: syncDeptId,
            },
         }).catch(() => null);

         const isPtjAdminPosition = !!umUser.position_code && umUser.position_code !== 'STAFF';
         if (isPtjAdminPosition && user.role.role_name === 'STAFF') {
            const ptjRole = await this.prisma.role.findUnique({
               where: { role_name: 'PTJ_ADMIN' },
            });
            if (ptjRole) {
               await this.prisma.user.update({
                  where: { user_id: user.user_id },
                  data: { role_id: ptjRole.role_id },
               }).catch(() => null);
               user.role = ptjRole;
            }
         }
      }

      // 3. generate JWT
      const token = this.jwtService.sign({
         user_id: user.user_id,
         role: user.role.role_name,
      });

      // 4. redirect to frontend
      // Retrieve OAuth state (equipment ID) from callback query params or saved request property
      const state = req.query?.state || req.oauthState;
      console.log('[googleLogin] req.user.oauthState:', req.user?.oauthState, 'req.query.state:', req.query?.state, 'req.oauthState:', req.oauthState, 'selected state:', state);
      const redirectUrl = state
         ? `${frontendUrl}/sso-success?token=${token}&pending_check_in_equipment_id=${state}`
         : `${frontendUrl}/sso-success?token=${token}`;
      console.log('[googleLogin] redirecting to:', redirectUrl);
      return res.redirect(redirectUrl);
   }

   // Dev login endpoint for rapid local multi-persona testing
   async devLogin(personaId: string) {
      if (process.env.NODE_ENV === 'production') {
         throw new ForbiddenException({ code: 'dev_mode_only', message: 'Dev login is only available in development mode' });
      }

      const personas = getDevPersonas();
      const persona = personas.find((p) => p.persona_id === personaId);

      if (!persona) {
         throw new BadRequestException({ code: 'persona_not_found', message: `Dev persona "${personaId}" not found` });
      }

      // 1. Find role
      const role = await this.prisma.role.findUnique({
         where: { role_name: persona.role },
      });

      if (!role) {
         throw new BadRequestException({ code: 'role_not_found', message: `Role "${persona.role}" not found in database` });
      }

      // 2. Lookup faculty and department if specified
      let facultyId: string | undefined;
      let departmentId: string | undefined;

      if (persona.faculty_name) {
         const faculty = await this.prisma.faculty.findFirst({
            where: { faculty_name: { equals: persona.faculty_name, mode: 'insensitive' } },
         });
         facultyId = faculty?.faculty_id;
      }

      if (persona.department_name) {
         const department = await this.prisma.department.findFirst({
            where: { department_name: { equals: persona.department_name, mode: 'insensitive' } },
         });
         departmentId = department?.department_id;
         if (!facultyId && department?.faculty_id) {
            facultyId = department.faculty_id;
         }
      }

      // 3. Find or Upsert user
      let user = await this.prisma.user.findUnique({
         where: { email: persona.email },
         include: { role: true, internal_user: true },
      });

      const isStudentPersona = persona.role.includes('STUDENT');
      const isAdminPersona = persona.role === 'SUPER_ADMIN' || persona.role === 'LAB_ADMIN';
      const personaPosition = isStudentPersona || isAdminPersona
         ? null
         : persona.position || 'Staff';


      if (!user) {
         user = await this.prisma.user.create({
            data: {
               email: persona.email,
               full_name: persona.full_name,
               role_id: role.role_id,
               internal_user: {
                  create: {
                     matric_or_staff_id: persona.matric_or_staff_id,
                     position: personaPosition,
                     faculty_id: facultyId,
                     department_id: departmentId,
                  },
               },
            },
            include: { role: true, internal_user: true },
         });
      } else {
         // Update existing user to match persona's latest role and faculty/department
         user = await this.prisma.user.update({
            where: { email: persona.email },
            data: {
               full_name: persona.full_name,
               role_id: role.role_id,
               internal_user: user.internal_user
                  ? {
                       update: {
                          matric_or_staff_id: persona.matric_or_staff_id,
                          position: personaPosition,
                          faculty_id: facultyId,
                          department_id: departmentId,
                       },
                    }
                  : {
                       create: {
                          matric_or_staff_id: persona.matric_or_staff_id,
                          position: personaPosition,
                          faculty_id: facultyId,
                          department_id: departmentId,
                       },
                    },
            },
            include: { role: true, internal_user: true },
         });
      }

      // 4. Generate JWT
      const token = this.jwtService.sign({
         user_id: user.user_id,
         role: user.role.role_name,
      });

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

   getDevPersonas() {
      if (process.env.NODE_ENV === 'production') {
         throw new ForbiddenException({ code: 'dev_mode_only', message: 'Dev personas are only available in development mode' });
      }
      return getDevPersonas();
   }
}
