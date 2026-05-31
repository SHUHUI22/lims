import { Module } from '@nestjs/common';
import { EquipmentManagementController } from './equipment-management.controller';
import { EquipmentManagementService } from './equipment-management.service';
import { BlockedScheduleController } from './blocked-schedule.controller';
import { BlockedScheduleService } from './blocked-schedule.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
   imports: [PrismaModule],
   controllers: [EquipmentManagementController, BlockedScheduleController],
   providers: [EquipmentManagementService, BlockedScheduleService],
})
export class EquipmentManagementModule {}
