import {
   Body,
   Controller,
   Delete,
   Get,
   Param,
   Patch,
   Post,
   Req,
   UseGuards,
   Query,
   DefaultValuePipe,
   ParseIntPipe,
   ParseUUIDPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ManageLabsService } from './manage-labs.service';
import { AssignLabAdminDto } from './dto/assign-lab-admin.dto';

@Controller('manage-labs')
export class ManageLabsController {
   constructor(private manageLabsService: ManageLabsService) {}

   @Get()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   getLabs(
      @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
      @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
      @Query('q') q?: string,
      @Query('faculty_id') faculty_id?: string
   ) {
      return this.manageLabsService.getLabs({ page, pageSize, q, faculty_id });
   }

   @Get('available')
   @UseGuards(AuthGuard('jwt'))
   getAvailableLabs(@Req() req: any) {
      return this.manageLabsService.getLabsForUser(req.user);
   }

   @Get('faculties')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   getFaculties() {
      return this.manageLabsService.getFaculties();
   }

   @Get('departments')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   getDepartments(@Query('faculty_id') facultyId?: string) {
      return this.manageLabsService.getDepartments(facultyId);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   createLab(
      @Body()
      body: {
         faculty_id: string;
         department_id: string;
         lab_name: string;
         location: string;
      }
   ) {
      return this.manageLabsService.createLab(body);
   }

   @Patch(':labId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   updateLab(
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body()
      body: {
         faculty_id?: string;
         department_id?: string;
         lab_name?: string;
         location?: string;
      }
   ) {
      return this.manageLabsService.updateLab(labId, body);
   }

   @Delete(':labId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   deleteLab(@Param('labId', ParseUUIDPipe) labId: string) {
      return this.manageLabsService.deleteLab(labId);
   }

   @Get(':labId/admins')
   @UseGuards(AuthGuard('jwt'))
   listAdmins(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      return this.manageLabsService.listLabAdminsForUser(req.user, labId);
   }

   @Post(':labId/admins')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   assignAdmin(
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body() body: AssignLabAdminDto
   ) {
      return this.manageLabsService.assignLabAdmin(labId, body.user_id);
   }

   @Delete(':labId/admins/:userId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   unassignAdmin(
      @Param('labId', ParseUUIDPipe) labId: string,
      @Param('userId') userId: string
   ) {
      return this.manageLabsService.unassignLabAdmin(labId, userId);
   }
}
