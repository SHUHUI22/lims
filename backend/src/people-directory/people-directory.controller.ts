import {
   Controller,
   Get,
   Query,
   Req,
   UseGuards,
   DefaultValuePipe,
   ParseIntPipe,
   ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PeopleDirectoryService } from './people-directory.service';

@Controller('people-directory')
export class PeopleDirectoryController {
   constructor(private peopleDirectoryService: PeopleDirectoryService) {}

   private assertSuperAdmin(user: { role?: string }) {
      if (user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }
   }

   @Get()
   @UseGuards(AuthGuard('jwt'))
   async search(
      @Req() req: any,
      @Query('role') role?: string,
      @Query('q') q?: string,
      @Query('labId') labId?: string,
      @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
      @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number
   ) {
      this.assertSuperAdmin(req.user);

      if (role && role.toUpperCase() !== 'INTERNAL') {
         return [];
      }

      return this.peopleDirectoryService.searchInternalUsers(q, limit, offset, labId);
   }
}
