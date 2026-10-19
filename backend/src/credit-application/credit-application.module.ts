import { Module } from '@nestjs/common';
import { CreditApplicationController } from './credit-application.controller';
import { CreditApplicationService } from './credit-application.service';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationModule } from '../notification/notification.module';
import { MockUmModule } from '../mock-um/mock-um.module';

@Module({
   imports: [PrismaModule, NotificationModule, MockUmModule],
   controllers: [CreditApplicationController],
   providers: [CreditApplicationService],
   exports: [CreditApplicationService],
})
export class CreditApplicationModule {}
