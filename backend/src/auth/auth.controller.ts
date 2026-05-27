import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { AuthGuard } from '@nestjs/passport';

@Controller('auth')
export class AuthController {
   constructor(private authService: AuthService) {}

   @Post('register')
   register(@Body() dto: RegisterDto) {
      return this.authService.register(dto);
   }

   @Post('login-external')
   login(@Body() body: { email: string; password: string }) {
      return this.authService.login(body.email, body.password);
   }

   @Post('forgot-password')
   forgotPassword(@Body() body: { email: string }) {
      return this.authService.forgotPassword(body.email);
   }

   @Post('reset-password')
   resetPassword(
      @Body()
      body: {
         token: string;
         newPassword: string;
      }
   ) {
      return this.authService.resetPassword(body.token, body.newPassword);
   }

   // Google SSO entry point
   // Redirects user to Google login page via Passport Google Strategy
   @Get('google')
   @UseGuards(AuthGuard('google'))
   async googleAuth() {}

   // Google callback endpoint
   // Google redirects user here after login success
   // AuthGuard('google') processes Google response before reaching service
   @Get('google/callback')
   @UseGuards(AuthGuard('google'))
   googleAuthRedirect(@Req() req, @Res() res) {
      return this.authService.googleLogin(req, res);
   }
}
