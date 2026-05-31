import {
   Body,
   Controller,
   Delete,
   Get,
   Param,
   ParseUUIDPipe,
   Patch,
   Post,
   Req,
   UploadedFile,
   UseGuards,
   UseInterceptors,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { EquipmentManagementService } from './equipment-management.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';

@Controller('equipment-management')
export class EquipmentManagementController {
   constructor(private equipmentManagementService: EquipmentManagementService) {}

   @Get()
   @UseGuards(AuthGuard('jwt'))
   listEquipments(@Req() req: any) {
      return this.equipmentManagementService.listEquipments(req.user);
   }

   @Get(':equipmentId')
   @UseGuards(AuthGuard('jwt'))
   getEquipment(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.getEquipmentById(req.user, equipmentId);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'))
   @UseInterceptors(
      FileInterceptor('image', {
         // Saves uploaded file to: /uploads/equipment
         // Creates folder if it doesn't exist
         storage: diskStorage({
            destination: (_req, _file, callback) => {
               const uploadDir = join(process.cwd(), 'uploads', 'equipment');
               mkdirSync(uploadDir, { recursive: true });
               callback(null, uploadDir);
            },
            filename: (_req, file, callback) => {
               const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
               callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
            },
         }),
      })
   )

   // ValidationPipe with whitelist and transform options to ensure DTO validation and transformation
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   createEquipment(@Req() req: any, @Body() body: CreateEquipmentDto, @UploadedFile() image?: any) {
      return this.equipmentManagementService.createEquipment(req.user, body, image);
   }

   @Patch(':equipmentId')
   @UseGuards(AuthGuard('jwt'))
   @UseInterceptors(
      FileInterceptor('image', {
         storage: diskStorage({
            destination: (_req, _file, callback) => {
               const uploadDir = join(process.cwd(), 'uploads', 'equipment');
               mkdirSync(uploadDir, { recursive: true });
               callback(null, uploadDir);
            },
            filename: (_req, file, callback) => {
               const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
               callback(null, `${uniqueSuffix}${extname(file.originalname)}`);
            },
         }),
      })
   )
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   updateEquipment(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: CreateEquipmentDto,
      @UploadedFile() image?: any
   ) {
      return this.equipmentManagementService.updateEquipment(req.user, equipmentId, body, image);
   }

   @Delete(':equipmentId')
   @UseGuards(AuthGuard('jwt'))
   deleteEquipment(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.deleteEquipment(req.user, equipmentId);
   }

   @Post(':equipmentId/qr')
   @UseGuards(AuthGuard('jwt'))
   regenerateQr(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.regenerateEquipmentQr(req.user, equipmentId);
   }
}
