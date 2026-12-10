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
import { EquipmentAdminGuard } from '../equipment-management/equipment-admin.guard';
import { BreakdownService } from './breakdown.service';
import { BreakdownRecordDto } from './dto/history-records.dto';

@Controller('equipment-management/:equipmentId/breakdown-history')
@UseGuards(AuthGuard('jwt'))
export class BreakdownController {
   constructor(private readonly service: BreakdownService) {}

   @Get()
   getHistory(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getHistory(equipmentId);
   }

   @Post()
   @UseGuards(EquipmentAdminGuard)
   createRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: BreakdownRecordDto
   ) {
      return this.service.createRecord(equipmentId, body);
   }

   @Patch(':id')
   @UseGuards(EquipmentAdminGuard)
   updateRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: BreakdownRecordDto
   ) {
      return this.service.updateRecord(equipmentId, id, body);
   }

   @Delete(':id')
   @UseGuards(EquipmentAdminGuard)
   deleteRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string
   ) {
      return this.service.deleteRecord(equipmentId, id);
   }
}
