import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ProfileService } from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Controller('profile')
export class ProfileController {
   constructor(private profileService: ProfileService) {}

   @Get()
   @UseGuards(AuthGuard('jwt'))
   getProfile(@Req() req: any) {
      return this.profileService.getProfile(req.user.user_id);
   }

   @Patch()
   @UseGuards(AuthGuard('jwt'))
   updateProfile(@Req() req: any, @Body() body: UpdateProfileDto) {
      return this.profileService.updateProfile(req.user.user_id, body);
   }
}
