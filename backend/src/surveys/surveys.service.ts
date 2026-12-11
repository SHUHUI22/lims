import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class SurveysService {
   constructor(
      private prisma: PrismaService,
      private notificationService: NotificationService
   ) {}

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
         throw new NotFoundException({ code: 'survey_question_not_found' });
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
         throw new NotFoundException({ code: 'survey_question_not_found' });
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
         include: {
            equipment: true,
            user: true,
            result: true,
         },
      });

      if (!booking) {
         throw new NotFoundException({ code: 'booking_not_found' });
      }

      if (booking.user_id !== userId) {
         throw new BadRequestException({ code: 'booking_not_owned' });
      }

      // Check if status is COMPLETED
      if (booking.status !== 'COMPLETED') {
         throw new BadRequestException({ code: 'booking_not_completed' });
      }

      // 2. Check if survey has already been submitted for this booking
      const existingResponse = await this.prisma.surveyResponse.findUnique({
         where: { booking_id: bookingId },
      });

      if (existingResponse) {
         throw new BadRequestException({ code: 'survey_already_completed' });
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
            throw new BadRequestException({ code: 'survey_rating_required' });
         }
         // whole numbers only: "abc" or 3.5 would otherwise slip past the range check
         if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            throw new BadRequestException({ code: 'survey_rating_out_of_range' });
         }
      }

      // 4. Create response and answers transactionally
      const savedResponse = await this.prisma.$transaction(async (tx) => {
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

      // 5. If booking has an ISO or INDUSTRIAL result, notify assigned PIC & Lab Admin
      try {
         if (booking.result && (booking.result.classification === 'ISO' || booking.result.classification === 'INDUSTRIAL')) {
            const classificationLabel = booking.result.classification === 'ISO' ? 'ISO' : 'Industrial';
            const customerName = booking.user.full_name || 'Customer';
            const customerEmail = booking.user.email || '';
            const shortBookingId = booking.booking_id.substring(0, 8).toUpperCase() + '...';

            const inAppMessage = `Customer survey completed for Booking ID: ${shortBookingId} , please proceed to email the confidential laboratory result (${classificationLabel}) to ${customerName} (${customerEmail}).`;
            const emailTitle = 'Survey Response Completed';
            const emailSubject = 'LIMS Notification: Survey Response Completed';
            const emailContent = `Customer survey completed for Booking ID: ${shortBookingId} , please proceed to email the confidential laboratory result (${classificationLabel}) to ${customerName} (${customerEmail}).`;
            const footerText = 'You can log in to the LIMS portal to view more details and manage the results.';

            // Resolve recipients (PIC + Lab Admins of the lab + Result uploader)
            const picEmails = booking.equipment.pic_email
               ? booking.equipment.pic_email
                  .split(',')
                  .map((e: string) => e.trim().toLowerCase())
                  .filter(Boolean)
               : [];

            const labAdmins = await this.prisma.labAdmin.findMany({
               where: { lab_id: booking.equipment.lab_id },
               select: { user_id: true },
            });
            const labAdminUserIds = labAdmins.map((la: any) => la.user_id);

            const adminUsers = await this.prisma.user.findMany({
               where: { user_id: { in: labAdminUserIds } },
               select: { user_id: true, email: true },
            });

            let recipientUserIds: string[] = [];
            const notifiedEmails = new Set<string>();

            if (picEmails.length > 0) {
               const matchingAdmins = adminUsers.filter(
                  (u: any) => u.email && picEmails.includes(u.email.toLowerCase())
               );

               if (matchingAdmins.length > 0) {
                  recipientUserIds.push(...matchingAdmins.map((u: any) => u.user_id));
               } else {
                  const picUsers = await this.prisma.user.findMany({
                     where: {
                        email: { in: picEmails, mode: 'insensitive' },
                     },
                     select: { user_id: true, email: true },
                  });
                  if (picUsers.length > 0) {
                     recipientUserIds.push(...picUsers.map((u: any) => u.user_id));
                     picUsers.forEach((u: any) => {
                        if (u.email) notifiedEmails.add(u.email.toLowerCase());
                     });
                  }
               }
            }

            if (recipientUserIds.length === 0) {
               recipientUserIds.push(...labAdminUserIds);
            }

            if (booking.result.uploaded_by) {
               recipientUserIds.push(booking.result.uploaded_by);
            }

            recipientUserIds = Array.from(new Set(recipientUserIds));

            for (const adminUserId of recipientUserIds) {
               try {
                  await this.notificationService.createResultNotification(
                     adminUserId,
                     {
                        text: inAppMessage,
                        code: 'survey_completed_confidential',
                        params: {
                           bookingId: booking.booking_id.substring(0, 8).toUpperCase(),
                           classification: classificationLabel.toLowerCase(),
                           customer: customerName,
                           email: customerEmail,
                        },
                     },
                     emailTitle,
                     emailContent,
                     emailSubject,
                     footerText
                  );
                  const u = await this.prisma.user.findUnique({
                     where: { user_id: adminUserId },
                     select: { email: true },
                  });
                  if (u?.email) notifiedEmails.add(u.email.toLowerCase());
               } catch (notifErr) {
                  console.error('Failed to notify admin user:', adminUserId, notifErr);
               }
            }

            // If any picEmails are not registered user accounts, dispatch direct email
            for (const picEmail of picEmails) {
               if (!notifiedEmails.has(picEmail)) {
                  // sendDirectResultNotificationEmail logs its own send failure and does not throw
                  await this.notificationService.sendDirectResultNotificationEmail(
                     picEmail,
                     booking.equipment.pic_name || 'Person-in-Charge',
                     emailTitle,
                     emailContent,
                     emailSubject,
                     footerText
                  );
               }
            }
         }
      } catch (err) {
         console.error('Failed to dispatch survey completion notifications:', err);
      }

      return savedResponse;
   }
}
