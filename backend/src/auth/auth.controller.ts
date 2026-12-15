import {
   Body,
   Controller,
   Get,
   Post,
   Req,
   Res,
   UseGuards,
   Injectable,
   ExecutionContext,
} from '@nestjs/common';
import type { Response } from 'express';
import { getFrontendUrl, isGoogleLoginConfigured } from '../common/config/app-urls';
import { AuthService } from './auth.service';
import { isUatMode } from './uat-mode';
import { RegisterDto } from './dto/register.dto';
import { AuthGuard } from '@nestjs/passport';
import {
   PersonaLoginDto,
   ForgotPasswordDto,
   LoginDto,
   ResetPasswordDto,
} from './dto/auth-requests.dto';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
   // UM login is not set up on this server: back to the login page with a message
   canActivate(context: ExecutionContext) {
      if (!isGoogleLoginConfigured()) {
         const res = context.switchToHttp().getResponse<Response>();
         res.redirect(`${getFrontendUrl()}/login?error=sso_not_configured`);
         return false;
      }
      return super.canActivate(context);
   }

   getAuthenticateOptions() {
      // always show Google's account picker, so a shared computer does not log in the last user
      return { prompt: 'select_account' };
   }
}

@Controller('auth')
export class AuthController {
   constructor(private authService: AuthService) {}

   @Post('register')
   register(@Body() dto: RegisterDto) {
      return this.authService.register(dto);
   }

   @Post('login-external')
   login(@Body() body: LoginDto) {
      return this.authService.login(body.email, body.password);
   }

   @Post('forgot-password')
   forgotPassword(@Body() body: ForgotPasswordDto) {
      return this.authService.forgotPassword(body.email);
   }

   @Post('reset-password')
   resetPassword(@Body() body: ResetPasswordDto) {
      return this.authService.resetPassword(body.token, body.newPassword);
   }

   // Google SSO entry point
   // Redirects user to Google login page via Passport Google Strategy
   @Get('google')
   @UseGuards(GoogleAuthGuard)
   async googleAuth() {}

   // Google callback endpoint
   // Google redirects user here after login success
   // AuthGuard('google') processes Google response before reaching service
   @Get('google/callback')
   @UseGuards(GoogleAuthGuard)
   googleAuthRedirect(@Req() req, @Res() res) {
      return this.authService.googleLogin(req, res);
   }

   // Test user (persona) login: on in development, or when UAT_MODE=true
   @Post('persona-login')
   personaLogin(@Body() body: PersonaLoginDto) {
      return this.authService.personaLogin(body.persona_id);
   }

   @Get('personas')
   getPersonas() {
      return this.authService.getPersonas();
   }

   // Public: tells the frontend whether to show the UAT persona login
   @Get('uat-status')
   getUatStatus() {
      return { uat_mode: isUatMode() };
   }
}
