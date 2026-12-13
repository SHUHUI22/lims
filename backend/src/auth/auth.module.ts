import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailerModule } from '@nestjs-modules/mailer';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaModule } from '../prisma/prisma.module';
import { GoogleStrategy } from './google.strategy';
import { JwtStrategy } from './jwt.strategy';
import { PassportModule } from '@nestjs/passport/dist/passport.module';
import { MockUmModule } from '../mock-um/mock-um.module';

@Module({
   imports: [
      PrismaModule,
      PassportModule,
      MockUmModule,
      JwtModule.register({
         secret: process.env.JWT_SECRET,
         signOptions: { expiresIn: '1d' },
      }),
      MailerModule.forRoot({
         transport: {
            host: 'smtp.gmail.com',
            port: 587,
            secure: false,
            pool: true,
            maxConnections: 3,
            auth: {
               user: process.env.MAIL_USER,
               pass: process.env.MAIL_PASS,
            },
         },
         // Every email (password reset and all notifications) is sent from MAIL_USER in .env
         defaults: {
            from: `"fyplims" <${process.env.MAIL_USER ?? ''}>`,
         },
      }),
   ],
   controllers: [AuthController],
   providers: [AuthService, GoogleStrategy, JwtStrategy],
   exports: [JwtStrategy],
})
export class AuthModule {}