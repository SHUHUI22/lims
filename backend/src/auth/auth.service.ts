import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { MailerService } from '@nestjs-modules/mailer';
import { getAdminSeedConfig } from './admin-sso.config';

@Injectable()
export class AuthService {
   constructor(
      private prisma: PrismaService,
      private jwtService: JwtService,
      private mailerService: MailerService
   ) {}

   // Register a new user
   async register(dto: RegisterDto) {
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

      // 3. Build reset URL
      const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

      // 4. Send email
      await this.mailerService.sendMail({
         to: user.email,
         subject: 'LIMS Password Reset',
         html: `
         <h2>LIMS Password Reset</h2>

         <p>Click the link below to reset your password:</p>
         
         <p>
            <a href="${resetUrl}" target="_blank">
               👉 Reset Password
            </a>
         </p>

         <p>This link expires in 15 minutes.</p>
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
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

      if (!req.user) {
         return res.redirect(`${frontendUrl}/login?error=sso_login_failed`);
      }

         if (!req.user.isAllowedLogin) {
         return res.redirect(`${frontendUrl}/login?error=not_um_user`);
      }

      const email = req.user.email;

      // 1. Check if user exists in database
      let user = await this.prisma.user.findUnique({
         where: { email },

         include: {
            role: true,
         },
      });

      // 2. first login → create internal user
      if (!user) {
         const parsed = this.parseSSOUser(email);

         if (!parsed || !parsed.id) {
            return res.redirect(`${frontendUrl}/login?error=not_um_user`);
         }

         const role = await this.prisma.role.findUnique({
            where: {
               role_name: parsed.role,
            },
         });

         if (!role) {
            return res.redirect(`${frontendUrl}/login?error=role_not_found`);
         }

         // Lookup default faculty and department 
         const defaultFaculty = await this.prisma.faculty.findUnique({
            where: {
               faculty_name: 'Faculty of Computer Science and Information Technology',
            },
         });

         const defaultDepartment = await this.prisma.department.findUnique({
            where: {
               department_name: 'Department of Software Engineering',
            },
         });

         user = await this.prisma.user.create({
            data: {
               email,
               full_name: req.user.full_name,

               role_id: role.role_id,

               internal_user: {
                  create: {
                     matric_or_staff_id: parsed.id,
                     department_id: defaultDepartment?.department_id,
                     faculty_id: defaultFaculty?.faculty_id,
                  },
               },
            },

            include: {
               role: true,
            },
         });
      }

      // 3. generate JWT
      const token = this.jwtService.sign({
         user_id: user.user_id,
         role: user.role.role_name,
      });

      // 4. redirect to frontend
      return res.redirect(`${frontendUrl}/sso-success?token=${token}`);
   }

   private parseSSOUser(email: string) {
      const adminSeedConfig = getAdminSeedConfig();

      const student = email.match(/^(\d+)@siswa\.um\.edu\.my$/);

      if (student) {
         return {
            role: 'UG_STUDENT',
            id: student[1],
         };
      }

      if (email.endsWith('@um.edu.my')) {
         return {
            role: 'STAFF',
            id: email,
         };
      }

         if (email === adminSeedConfig.labAdminEmail) {
            return {
               role: 'LAB_ADMIN',
               id: 'LAB001',
            };
         }

         if (email === adminSeedConfig.ptjAdminEmail) {
            return {
               role: 'PTJ_ADMIN',
               id: 'PTJ001',
            };
         }

         if (email === adminSeedConfig.superAdminEmail) {
            return {
               role: 'SUPER_ADMIN',
               id: 'SUPER001',
            };
         }

      return null;
   }
}
