import {
   Body,
   Controller,
   Delete,
   ForbiddenException,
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
import { ManageLabsService } from './manage-labs.service';
import { AssignLabAdminDto } from './dto/assign-lab-admin.dto';

@Controller('manage-labs')
export class ManageLabsController {
   constructor(private manageLabsService: ManageLabsService) {}

   private assertSuperAdmin(user: { role?: string }) {
      if (user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }
   }

   @Get()
   @UseGuards(AuthGuard('jwt'))
   getLabs(
      @Req() req: any,
      @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
      @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
      @Query('q') q?: string,
      @Query('faculty_id') faculty_id?: string
   ) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.getLabs({ page, pageSize, q, faculty_id });
   }

   @Get('available')
   @UseGuards(AuthGuard('jwt'))
   getAvailableLabs(@Req() req: any) {
      return this.manageLabsService.getLabsForUser(req.user);
   }

   @Get('faculties')
   @UseGuards(AuthGuard('jwt'))
   getFaculties(@Req() req: any) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.getFaculties();
   }

   @Get('departments')
   @UseGuards(AuthGuard('jwt'))
   getDepartments(@Req() req: any, @Query('faculty_id') facultyId?: string) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.getDepartments(facultyId);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'))
   createLab(
      @Req() req: any,
      @Body()
      body: {
         faculty_id: string;
         department_id: string;
         lab_name: string;
         location: string;
      }
   ) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.createLab(body);
   }

   @Patch(':labId')
   @UseGuards(AuthGuard('jwt'))
   updateLab(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body()
      body: {
         faculty_id?: string;
         department_id?: string;
         lab_name?: string;
         location?: string;
      }
   ) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.updateLab(labId, body);
   }

   @Delete(':labId')
   @UseGuards(AuthGuard('jwt'))
   deleteLab(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.deleteLab(labId);
   }

   @Get(':labId/admins')
   @UseGuards(AuthGuard('jwt'))
   listAdmins(@Req() req: any, @Param('labId', ParseUUIDPipe) labId: string) {
      return this.manageLabsService.listLabAdminsForUser(req.user, labId);
   }

   @Post(':labId/admins')
   @UseGuards(AuthGuard('jwt'))
   assignAdmin(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Body() body: AssignLabAdminDto
   ) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.assignLabAdmin(labId, body.user_id);
   }

   @Delete(':labId/admins/:userId')
   @UseGuards(AuthGuard('jwt'))
   unassignAdmin(
      @Req() req: any,
      @Param('labId', ParseUUIDPipe) labId: string,
      @Param('userId') userId: string
   ) {
      this.assertSuperAdmin(req.user);

      return this.manageLabsService.unassignLabAdmin(labId, userId);
   }
}
