import {
   Controller,
   Get,
   Query,
   UseGuards,
   DefaultValuePipe,
   ParseIntPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PeopleDirectoryService } from './people-directory.service';

@Controller('people-directory')
export class PeopleDirectoryController {
   constructor(private peopleDirectoryService: PeopleDirectoryService) {}

   @Get()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   async search(
      @Query('role') role?: string,
      @Query('q') q?: string,
      @Query('labId') labId?: string,
      @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
      @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number
   ) {
      if (role && role.toUpperCase() !== 'INTERNAL') {
         return [];
      }

      return this.peopleDirectoryService.searchInternalUsers(q, limit, offset, labId);
   }
}
