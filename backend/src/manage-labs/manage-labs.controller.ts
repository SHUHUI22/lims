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
   BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ManageLabsService } from './manage-labs.service';
import { AssignLabAdminDto } from './dto/assign-lab-admin.dto';
import { CreateLabDto, UpdateLabDto } from './dto/lab.dto';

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

   // Lab admins the Super Admin can add to a lab: search by name, email or staff ID.
   // With lab_id, admins already in that lab are left out.
   @Get('admin-candidates')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   searchAdminCandidates(
      @Query('q') q?: string,
      @Query('lab_id', new ParseUUIDPipe({ optional: true })) labId?: string,
      @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
      @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset = 0
   ) {
      // paging numbers: a negative offset or a limit below 1 is a 400 instead of a database error
      const failed = [...(offset < 0 ? ['offset'] : []), ...(limit < 1 ? ['limit'] : [])];
      if (failed.length) {
         throw new BadRequestException({ code: 'validation_failed', fields: failed });
      }
      return this.manageLabsService.searchAdminCandidates(q, limit, offset, labId);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   createLab(@Body() body: CreateLabDto) {
      return this.manageLabsService.createLab(body);
   }

   @Patch(':labId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   updateLab(@Param('labId', ParseUUIDPipe) labId: string, @Body() body: UpdateLabDto) {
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
   assignAdmin(@Param('labId', ParseUUIDPipe) labId: string, @Body() body: AssignLabAdminDto) {
      return this.manageLabsService.assignLabAdmin(labId, body.user_id);
   }

   @Delete(':labId/admins/:userId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   unassignAdmin(@Param('labId', ParseUUIDPipe) labId: string, @Param('userId', ParseUUIDPipe) userId: string) {
      return this.manageLabsService.unassignLabAdmin(labId, userId);
   }
}
