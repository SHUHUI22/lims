import {
   Controller,
   Get,
   Post,
   Patch,
   Delete,
   Body,
   Param,
   Req,
   UseGuards,
   ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SurveysService } from './surveys.service';

@Controller('surveys')
export class SurveysController {
   constructor(private surveysService: SurveysService) {}

   // 1. Get active survey questions (For normal users)
   @Get('questions')
   @UseGuards(AuthGuard('jwt'))
   getActiveQuestions() {
      return this.surveysService.getActiveQuestions();
   }

   // 2. Get all questions including inactive ones (Super Admin only)
   @Get('questions/admin')
   @UseGuards(AuthGuard('jwt'))
   getAllQuestionsForAdmin(@Req() req: any) {
      if (req.user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'super_admin_required' });
      }
      return this.surveysService.getAllQuestionsForAdmin();
   }

   // 3. Create a new question (Super Admin only)
   @Post('questions')
   @UseGuards(AuthGuard('jwt'))
   createQuestion(
      @Req() req: any,
      @Body() body: { section: string; description: string; display_order?: number }
   ) {
      if (req.user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'super_admin_required' });
      }
      return this.surveysService.createQuestion(body);
   }

   // 4. Update a question (Super Admin only)
   @Patch('questions/:id')
   @UseGuards(AuthGuard('jwt'))
   updateQuestion(
      @Req() req: any,
      @Param('id') id: string,
      @Body() body: { section?: string; description?: string; display_order?: number }
   ) {
      if (req.user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'super_admin_required' });
      }
      return this.surveysService.updateQuestion(id, body);
   }

   // 5. Toggle active status of a question (Super Admin only)
   @Delete('questions/:id')
   @UseGuards(AuthGuard('jwt'))
   toggleQuestionActive(@Req() req: any, @Param('id') id: string) {
      if (req.user.role !== 'SUPER_ADMIN') {
         throw new ForbiddenException({ code: 'super_admin_required' });
      }
      return this.surveysService.toggleQuestionActive(id);
   }

   // 6. Submit a customer survey
   @Post('submit')
   @UseGuards(AuthGuard('jwt'))
   submitSurvey(
      @Req() req: any,
      @Body() body: { booking_id: string; comment: string | null; ratings: Record<string, number> }
   ) {
      return this.surveysService.submitSurvey(
         req.user.user_id,
         body.booking_id,
         body.comment,
         body.ratings
      );
   }
}
