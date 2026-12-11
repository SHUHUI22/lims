import { Controller, Get, Post, Patch, Delete, Body, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SurveysService } from './surveys.service';
import {
   CreateSurveyQuestionDto,
   SubmitSurveyDto,
   UpdateSurveyQuestionDto,
} from './dto/survey.dto';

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
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   getAllQuestionsForAdmin() {
      return this.surveysService.getAllQuestionsForAdmin();
   }

   // 3. Create a new question (Super Admin only)
   @Post('questions')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   createQuestion(@Body() body: CreateSurveyQuestionDto) {
      return this.surveysService.createQuestion(body);
   }

   // 4. Update a question (Super Admin only)
   @Patch('questions/:id')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   updateQuestion(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateSurveyQuestionDto) {
      return this.surveysService.updateQuestion(id, body);
   }

   // 5. Toggle active status of a question (Super Admin only)
   @Delete('questions/:id')
   @UseGuards(AuthGuard('jwt'), RolesGuard)
   @Roles('SUPER_ADMIN')
   toggleQuestionActive(@Param('id', ParseUUIDPipe) id: string) {
      return this.surveysService.toggleQuestionActive(id);
   }

   // 6. Submit a customer survey
   @Post('submit')
   @UseGuards(AuthGuard('jwt'))
   submitSurvey(@Req() req: any, @Body() body: SubmitSurveyDto) {
      return this.surveysService.submitSurvey(
         req.user.user_id,
         body.booking_id,
         body.comment || null,
         body.ratings
      );
   }
}
