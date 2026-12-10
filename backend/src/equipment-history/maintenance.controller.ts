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
import { MaintenanceService } from './maintenance.service';
import { MaintenanceRecordDto } from './dto/history-records.dto';

@Controller('equipment-management/:equipmentId/maintenance-history')
@UseGuards(AuthGuard('jwt'))
export class MaintenanceController {
   constructor(private readonly service: MaintenanceService) {}

   @Get()
   getHistory(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getHistory(equipmentId);
   }

   @Post()
   @UseGuards(EquipmentAdminGuard)
   createRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: MaintenanceRecordDto
   ) {
      return this.service.createRecord(equipmentId, body);
   }

   @Patch(':id')
   @UseGuards(EquipmentAdminGuard)
   updateRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: MaintenanceRecordDto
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
