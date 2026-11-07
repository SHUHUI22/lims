import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EquipmentManagementModule } from './equipment-management/equipment-management.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { ManageLabsModule } from './manage-labs/manage-labs.module';
import { PeopleDirectoryModule } from './people-directory/people-directory.module';
import { EquipmentHistoryModule } from './equipment-history/equipment-history.module';
import { BookingModule } from './booking/booking.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { NotificationModule } from './notification/notification.module';
import { CreditConfigModule } from './credit-config/credit-config.module';
import { StorageModule } from './storage/storage.module';
import { ResultsModule } from './results/results.module';
import { SurveysModule } from './surveys/surveys.module';
import { MockUmModule } from './mock-um/mock-um.module';
import { StarModule } from './star/star.module';
import { ApprovalWorkflowModule } from './approval-workflow/approval-workflow.module';
import { FacultyModule } from './faculty/faculty.module';
import { CreditApplicationModule } from './credit-application/credit-application.module';
import { ReportsModule } from './reports/reports.module';

@Module({
   imports: [
      AuthModule,
      ProfileModule,
      PrismaModule,
      FacultyModule,
      ManageLabsModule,
      EquipmentManagementModule,
      PeopleDirectoryModule,
      EquipmentHistoryModule,
      BookingModule,
      DashboardModule,
      NotificationModule,
      CreditConfigModule,
      StorageModule,
      ResultsModule,
      SurveysModule,
      MockUmModule,
      StarModule,
      ApprovalWorkflowModule,
      CreditApplicationModule,
      ReportsModule,
   ],
   controllers: [AppController],
   providers: [AppService],
})
export class AppModule {}


