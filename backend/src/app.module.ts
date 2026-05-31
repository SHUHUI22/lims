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

@Module({
   imports: [
      AuthModule,
      ProfileModule,
      PrismaModule,
      ManageLabsModule,
      EquipmentManagementModule,
      PeopleDirectoryModule,
      EquipmentHistoryModule,
   ],
   controllers: [AppController],
   providers: [AppService],
})
export class AppModule {}
