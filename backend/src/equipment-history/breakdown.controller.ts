import {
   Controller,
   Get,
   Post,
   Patch,
   Delete,
   Body,
   Param,
   ParseUUIDPipe,
   UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BreakdownService } from './breakdown.service';

@Controller('equipment-management/:equipmentId/breakdown-history')
@UseGuards(AuthGuard('jwt'))
export class BreakdownController {
   constructor(private readonly service: BreakdownService) {}

   @Get()
   getHistory(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getHistory(equipmentId);
   }

   @Post()
   createRecord(@Param('equipmentId', ParseUUIDPipe) equipmentId: string, @Body() body: any) {
      return this.service.createRecord(equipmentId, body);
   }

   @Patch(':id')
   updateRecord(@Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
      return this.service.updateRecord(id, body);
   }

   @Delete(':id')
   deleteRecord(@Param('id', ParseUUIDPipe) id: string) {
      return this.service.deleteRecord(id);
   }
}
