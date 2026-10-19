import {
   Body,
   Controller,
   Get,
   Param,
   Post,
   Req,
   UseGuards,
   UsePipes,
   ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CreditApplicationService } from './credit-application.service';
import { CreateCreditApplicationDto } from './dto/create-credit-application.dto';
import { ReviewCreditApplicationDto } from './dto/review-credit-application.dto';

@Controller('credit-applications')
@UseGuards(AuthGuard('jwt'))
export class CreditApplicationController {
   constructor(private readonly service: CreditApplicationService) {}

   @Post()
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   apply(@Req() req: any, @Body() dto: CreateCreditApplicationDto) {
      return this.service.apply(req.user.user_id, dto);
   }

   @Get('my-applications')
   getMyApplications(@Req() req: any) {
      return this.service.getMyApplications(req.user.user_id);
   }

   @Get('my-transactions')
   getMyTransactions(@Req() req: any) {
      return this.service.getMyTransactions(req.user.user_id);
   }

   @Get('pending-approvals')
   getPendingApprovals(@Req() req: any) {
      return this.service.getPendingApprovals(req.user.user_id);
   }

   @Get('my-decisions')
   getMyDecisions(@Req() req: any) {
      return this.service.getMyDecisions(req.user.user_id);
   }

   @Get('all')
   getAllApplications() {
      return this.service.getAllApplications();
   }

   @Post(':id/review')
   @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
   review(
      @Req() req: any,
      @Param('id') applicationId: string,
      @Body() dto: ReviewCreditApplicationDto
   ) {
      return this.service.reviewStage(applicationId, req.user.user_id, dto);
   }
}
