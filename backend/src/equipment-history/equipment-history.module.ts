import { Module } from '@nestjs/common';
import { UsageLogsController } from './usage-logs.controller';
import { UsageLogsService } from './usage-logs.service';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';
import { CalibrationController } from './calibration.controller';
import { CalibrationService } from './calibration.service';
import { BreakdownController } from './breakdown.controller';
import { BreakdownService } from './breakdown.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
   imports: [PrismaModule],
   controllers: [
      UsageLogsController,
      MaintenanceController,
      CalibrationController,
      BreakdownController,
   ],
   providers: [UsageLogsService, MaintenanceService, CalibrationService, BreakdownService],
})
export class EquipmentHistoryModule {}
