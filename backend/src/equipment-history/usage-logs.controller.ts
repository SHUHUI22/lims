import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { UsageLogsService } from './usage-logs.service';

@Controller('equipment-management/:equipmentId/usage-logs')
@UseGuards(AuthGuard('jwt'))
export class UsageLogsController {
   constructor(private readonly service: UsageLogsService) {}

   @Get()
   getLogs(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getLogs(equipmentId);
   }
}
