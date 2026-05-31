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
   Req,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BlockedScheduleService } from './blocked-schedule.service';

@Controller('equipment-management/:equipmentId/blocked-schedules')
@UseGuards(AuthGuard('jwt'))
export class BlockedScheduleController {
   constructor(private readonly service: BlockedScheduleService) {}

   @Get()
   getBlockedSchedules(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getBlockedSchedules(equipmentId);
   }

   @Post()
   createBlockedSchedule(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: any
   ) {
      return this.service.createBlockedSchedule(req.user, equipmentId, body);
   }

   @Patch(':id')
   updateBlockedSchedule(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: any
   ) {
      return this.service.updateBlockedSchedule(req.user, equipmentId, id, body);
   }

   @Delete(':id')
   deleteBlockedSchedule(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string
   ) {
      return this.service.deleteBlockedSchedule(req.user, equipmentId, id);
   }
}
