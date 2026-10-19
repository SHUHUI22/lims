import {
   Body,
   Controller,
   Delete,
   ForbiddenException,
   Get,
   Param,
   Put,
   Query,
   Req,
   UseGuards,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { SetStageApproverDto } from './dto/set-stage-approver.dto';

@Controller('approval-workflows')
@UseGuards(AuthGuard('jwt'))
export class ApprovalWorkflowController {
   constructor(private readonly service: ApprovalWorkflowService) {}

   private assertSuperAdmin(user: { role?: string }) {
      if (user?.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({
            code: 'forbidden',
            message: 'Only SUPER_ADMIN can configure approval workflows.',
         });
      }
   }

   @Get()
   getWorkflows(@Req() req: any) {
      return this.service.getWorkflows();
   }

   @Get(':workflowId')
   getWorkflowById(@Param('workflowId') workflowId: string) {
      return this.service.getWorkflowById(workflowId);
   }

   @Put('stages/:stageId/approver')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   setStageApprover(
      @Req() req: any,
      @Param('stageId') stageId: string,
      @Body() dto: SetStageApproverDto,
   ) {
      this.assertSuperAdmin(req.user);
      return this.service.setStageApprover(stageId, dto);
   }

   @Delete('stages/:stageId/approver')
   deleteStageApprover(
      @Req() req: any,
      @Param('stageId') stageId: string,
      @Query('faculty_name') facultyName?: string,
      @Query('stage_approver_id') stageApproverId?: string,
   ) {
      this.assertSuperAdmin(req.user);
      return this.service.deleteStageApprover(stageId, facultyName, stageApproverId);
   }
}
