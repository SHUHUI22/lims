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
import { AuthService } from './auth.service';
import { isUatMode } from './uat-mode';
import { RegisterDto } from './dto/register.dto';
import { AuthGuard } from '@nestjs/passport';
import {
   DevLoginDto,
   ForgotPasswordDto,
   LoginDto,
   ResetPasswordDto,
} from './dto/auth-requests.dto';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
   getAuthenticateOptions(context: ExecutionContext) {
      const request = context.switchToHttp().getRequest();
      console.log('[GoogleAuthGuard] path:', request.path, 'query state:', request.query?.state);

      // Save state to request object so it survives Passport middleware processing
      if (request.query && request.query.state) {
         request.oauthState = request.query.state;
         console.log('[GoogleAuthGuard] saved oauthState:', request.oauthState);
      }

      return {
         state: request.query.state,
         prompt: 'select_account',
      };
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

   // Dev-only endpoints for fast local testing
   @Post('dev-login')
   devLogin(@Body() body: DevLoginDto) {
      return this.authService.devLogin(body.persona_id);
   }

   @Get('dev-personas')
   getDevPersonas() {
      return this.authService.getDevPersonas();
   }

   // Public: tells the frontend whether to show the UAT persona login
   @Get('uat-status')
   getUatStatus() {
      return { uat_mode: isUatMode() };
   }
}
