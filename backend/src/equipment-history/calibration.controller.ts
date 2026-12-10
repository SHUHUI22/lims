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
   UseInterceptors,
   UploadedFile,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { EquipmentAdminGuard } from '../equipment-management/equipment-admin.guard';
import { CalibrationService } from './calibration.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { CalibrationRecordDto } from './dto/history-records.dto';

const uploadInterceptorOptions = {
   storage: diskStorage({
      destination: (_req: any, _file: any, callback: any) => {
         const uploadDir = join(process.cwd(), 'uploads', 'equipment', 'certificates');
         mkdirSync(uploadDir, { recursive: true });
         callback(null, uploadDir);
      },
      filename: (_req: any, file: any, callback: any) => {
         const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
         callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
      },
   }),
};

@Controller('equipment-management/:equipmentId/calibration-history')
@UseGuards(AuthGuard('jwt'))
export class CalibrationController {
   constructor(private readonly service: CalibrationService) {}

   @Get()
   getHistory(@Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.service.getHistory(equipmentId);
   }

   @Post()
   @UseGuards(EquipmentAdminGuard)
   @UseInterceptors(FileInterceptor('file', uploadInterceptorOptions))
   createRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: CalibrationRecordDto,
      @UploadedFile() file?: any
   ) {
      return this.service.createRecord(equipmentId, body, file);
   }

   @Patch(':id')
   @UseGuards(EquipmentAdminGuard)
   @UseInterceptors(FileInterceptor('file', uploadInterceptorOptions))
   updateRecord(
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: CalibrationRecordDto,
      @UploadedFile() file?: any
   ) {
      return this.service.updateRecord(equipmentId, id, body, file);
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
