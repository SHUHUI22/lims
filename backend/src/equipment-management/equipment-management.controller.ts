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
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { EquipmentManagementService } from './equipment-management.service';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { diskUploadOptions, IMAGE_TYPES } from '../common/upload/upload-options';

// equipment photos are saved to uploads/equipment
const equipmentImageOptions = diskUploadOptions('equipment', IMAGE_TYPES);

@Controller('equipment-management')
export class EquipmentManagementController {
   constructor(private equipmentManagementService: EquipmentManagementService) {}

   @Get()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   listEquipments(@Req() req: any) {
      return this.equipmentManagementService.listEquipments(req.user);
   }

   @Get(':equipmentId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   getEquipment(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.getEquipmentById(req.user, equipmentId);
   }

   @Post()
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @UseInterceptors(
      FileInterceptor('image', equipmentImageOptions)
   )
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   createEquipment(@Req() req: any, @Body() body: CreateEquipmentDto, @UploadedFile() image?: any) {
      return this.equipmentManagementService.createEquipment(req.user, body, image);
   }

   @Patch(':equipmentId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @UseInterceptors(
      FileInterceptor('image', equipmentImageOptions)
   )
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   updateEquipment(
      @Req() req: any,
      @Param('equipmentId', ParseUUIDPipe) equipmentId: string,
      @Body() body: CreateEquipmentDto,
      @UploadedFile() image?: any
   ) {
      return this.equipmentManagementService.updateEquipment(req.user, equipmentId, body, image);
   }

   @Delete(':equipmentId')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   deleteEquipment(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.deleteEquipment(req.user, equipmentId);
   }

   @Post(':equipmentId/qr')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN', 'LAB_ADMIN')
   regenerateQr(@Req() req: any, @Param('equipmentId', ParseUUIDPipe) equipmentId: string) {
      return this.equipmentManagementService.regenerateEquipmentQr(req.user, equipmentId);
   }
}
