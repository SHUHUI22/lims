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
import { BlockedScheduleService } from './blocked-schedule.service';
import { EquipmentAdminGuard } from './equipment-admin.guard';
import { BlockedScheduleDto } from './dto/blocked-schedule.dto';

@Controller('equipment-management/:equipmentId/blocked-schedules')
@UseGuards(AuthGuard('jwt'))
export class BlockedScheduleController {
   constructor(private readonly service: BlockedScheduleService) {}

   @Get()
   getBlockedSchedules(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getBlockedSchedules(equipmentId);
   }

   @Post()
   @UseGuards(EquipmentAdminGuard)
   createBlockedSchedule(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: BlockedScheduleDto
   ) {
      return this.service.createBlockedSchedule(equipmentId, body);
   }

   @Patch(':id')
   @UseGuards(EquipmentAdminGuard)
   updateBlockedSchedule(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: BlockedScheduleDto
   ) {
      return this.service.updateBlockedSchedule(equipmentId, id, body);
   }

   @Delete(':id')
   @UseGuards(EquipmentAdminGuard)
   deleteBlockedSchedule(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string
   ) {
      return this.service.deleteBlockedSchedule(equipmentId, id);
   }
}
