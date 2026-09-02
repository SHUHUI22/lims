import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SurveysService {
   constructor(private prisma: PrismaService) {}

   // Get all active questions for the customer survey form
   async getActiveQuestions() {
      return this.prisma.surveyQuestion.findMany({
         where: { is_active: true },
         orderBy: { display_order: 'asc' },
      });
   }

   // Get all questions (active and inactive) for admin panel
   async getAllQuestionsForAdmin() {
      const questions = await this.prisma.surveyQuestion.findMany({
         orderBy: { display_order: 'asc' },
      });

      return Promise.all(
         questions.map(async (q) => {
            const answerCount = await this.prisma.surveyAnswer.count({
               where: { question_id: q.question_id },
            });
            return {
               ...q,
               has_answers: answerCount > 0,
            };
         })
      );
   }

   // Create a new question
   async createQuestion(data: { section: string; description: string; display_order?: number }) {
      let displayOrder = data.display_order;
      if (displayOrder === undefined || displayOrder === null) {
         // Find the last active question in the same section
         const lastInSection = await this.prisma.surveyQuestion.findFirst({
            where: { section: data.section, is_active: true },
            orderBy: { display_order: 'desc' },
         });

         if (lastInSection) {
            displayOrder = lastInSection.display_order + 1;
            // Shift all subsequent questions (gte target order) up by 1 globally
            await this.prisma.surveyQuestion.updateMany({
               where: { display_order: { gte: displayOrder } },
               data: { display_order: { increment: 1 } },
            });
         } else {
            // Append to the end of the survey if section is empty
            const maxOrder = await this.prisma.surveyQuestion.aggregate({
               where: { is_active: true },
               _max: { display_order: true },
            });
            displayOrder = (maxOrder._max.display_order ?? 0) + 1;
         }
      }

      return this.prisma.surveyQuestion.create({
         data: {
            section: data.section,
            description: data.description,
            display_order: displayOrder,
            is_active: true,
         },
      });
   }

   // Update question
   async updateQuestion(
      id: string,
      data: { section?: string; description?: string; display_order?: number }
   ) {
      const question = await this.prisma.surveyQuestion.findUnique({
         where: { question_id: id },
      });

      if (!question) {
         throw new NotFoundException('Survey question not found');
      }

      return this.prisma.surveyQuestion.update({
         where: { question_id: id },
         data: {
            section: data.section,
            description: data.description,
            display_order: data.display_order ?? question.display_order,
         },
      });
   }

   // Toggle active status (deactivate question)
   async toggleQuestionActive(id: string) {
      const question = await this.prisma.surveyQuestion.findUnique({
         where: { question_id: id },
      });

      if (!question) {
         throw new NotFoundException('Survey question not found');
      }

      return this.prisma.surveyQuestion.update({
         where: { question_id: id },
         data: { is_active: !question.is_active },
      });
   }

   // Submit customer survey response
   async submitSurvey(
      userId: string,
      bookingId: string,
      comment: string | null,
      ratings: Record<string, number> // Maps question_id -> rating (1-5)
   ) {
      // 1. Verify booking exists, is completed, and belongs to the user
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
      });

      if (!booking) {
         throw new NotFoundException('Booking not found');
      }

      if (booking.user_id !== userId) {
         throw new BadRequestException('You do not own this booking');
      }

      // Check if status is COMPLETED
      if (booking.status !== 'COMPLETED') {
         throw new BadRequestException('Results are only available for COMPLETED bookings');
      }

      // 2. Check if survey has already been submitted for this booking
      const existingResponse = await this.prisma.surveyResponse.findUnique({
         where: { booking_id: bookingId },
      });

      if (existingResponse) {
         throw new BadRequestException('Survey has already been completed for this booking');
      }

      // 3. Validate ratings
      const activeQuestions = await this.prisma.surveyQuestion.findMany({
         where: { is_active: true },
      });

      const activeQuestionIds = activeQuestions.map((q) => q.question_id);

      // Verify that all active questions are answered and rating is between 1 and 5
      for (const questionId of activeQuestionIds) {
         const rating = ratings[questionId];
         if (rating === undefined || rating === null) {
            throw new BadRequestException(`Rating is required for question: ${questionId}`);
         }
         if (rating < 1 || rating > 5) {
            throw new BadRequestException('Rating must be between 1 and 5');
         }
      }

      // 4. Create response and answers transactionally
      return this.prisma.$transaction(async (tx) => {
         const surveyResponse = await tx.surveyResponse.create({
            data: {
               booking_id: bookingId,
               user_id: userId,
               comment: comment,
            },
         });

         const answerData = Object.entries(ratings)
            .filter(([qId]) => activeQuestionIds.includes(qId)) // only save answers to active questions
            .map(([qId, rating]) => {
               const question = activeQuestions.find((q) => q.question_id === qId);
               return {
                  survey_id: surveyResponse.survey_id,
                  question_id: qId,
                  rating: rating,
                  question_text_snapshot: question?.description || null,
               };
            });

         await tx.surveyAnswer.createMany({
            data: answerData,
         });

         return surveyResponse;
      });
   }
}
