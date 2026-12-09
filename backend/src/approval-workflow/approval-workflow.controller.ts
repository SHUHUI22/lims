import {
   Body,
   Controller,
   Delete,
   Get,
   Param,
   Put,
   Query,
   UseGuards,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { SetStageApproverDto } from './dto/set-stage-approver.dto';

@Controller('approval-workflows')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class ApprovalWorkflowController {
   constructor(private readonly service: ApprovalWorkflowService) {}

   @Get()
   getWorkflows() {
      return this.service.getWorkflows();
   }

   @Get(':workflowId')
   getWorkflowById(@Param('workflowId') workflowId: string) {
      return this.service.getWorkflowById(workflowId);
   }

   @Put('stages/:stageId/approver')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   @Roles('SUPER_ADMIN')
   setStageApprover(
      @Param('stageId') stageId: string,
      @Body() dto: SetStageApproverDto,
   ) {
      return this.service.setStageApprover(stageId, dto);
   }

   @Delete('stages/:stageId/approver')
   @Roles('SUPER_ADMIN')
   deleteStageApprover(
      @Param('stageId') stageId: string,
      @Query('faculty_name') facultyName?: string,
      @Query('stage_approver_id') stageApproverId?: string,
   ) {
      return this.service.deleteStageApprover(stageId, facultyName, stageApproverId);
   }
}
