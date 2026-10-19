import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FacultyService } from './faculty.service';

@Controller('faculties')
@UseGuards(AuthGuard('jwt'))
export class FacultyController {
   constructor(private readonly facultyService: FacultyService) {}

   @Get()
   getFaculties(@Query('include_departments') includeDepartments?: string) {
      const shouldInclude = includeDepartments === 'true' || includeDepartments === '1';
      return this.facultyService.getFaculties(shouldInclude);
   }

   @Get('departments')
   getDepartments(@Query('faculty_id') facultyId?: string) {
      return this.facultyService.getDepartments(facultyId);
   }
}
