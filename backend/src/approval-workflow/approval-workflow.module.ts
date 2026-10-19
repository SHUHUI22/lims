import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationModule } from '../notification/notification.module';
import { ApprovalWorkflowController } from './approval-workflow.controller';
import { ApprovalWorkflowService } from './approval-workflow.service';

@Module({
   imports: [PrismaModule, NotificationModule],
   controllers: [ApprovalWorkflowController],
   providers: [ApprovalWorkflowService],
   exports: [ApprovalWorkflowService],
})
export class ApprovalWorkflowModule {}
