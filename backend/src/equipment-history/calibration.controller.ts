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
import { CalibrationService } from './calibration.service';

@Controller('equipment-management/:equipmentId/calibration-history')
@UseGuards(AuthGuard('jwt'))
export class CalibrationController {
   constructor(private readonly service: CalibrationService) {}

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
