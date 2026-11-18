import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ResultClassification } from '@prisma/client';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class ResultsService {
   constructor(
      private prisma: PrismaService,
      private notificationService: NotificationService
   ) { }

   // 1. Fetch completed bookings for results listing (based on role filters)
   async getAdminCompletedBookings(user: any) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException('Unauthorized access');
      }

      const whereClause: any = {
         status: 'COMPLETED',
      };

      if (user.role === 'LAB_ADMIN') {
         const dbUser = await this.prisma.user.findUnique({
            where: { user_id: user.user_id },
            select: { email: true },
         });
         const userEmail = dbUser?.email;

         if (!userEmail) {
            return []; // No email, no access
         }

         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { user_id: user.user_id },
            select: { lab_id: true },
         });
         const managedLabIds = labAdmins.map((la) => la.lab_id);

         if (managedLabIds.length === 0) {
            return []; // No labs managed
         }

         whereClause.equipment = {
            lab_id: { in: managedLabIds },
            pic_email: { contains: userEmail, mode: 'insensitive' },
         };
      }

      return this.prisma.booking.findMany({
         where: whereClause,
         include: {
            user: {
               select: {
                  full_name: true,
                  email: true,
                  contact_number: true,
                  role: {
                     select: {
                        role_name: true,
                     },
                  },
               },
            },
            equipment: {
               include: {
                  lab: true,
               },
            },
            result: {
               include: {
                  uploader: {
                     select: {
                        full_name: true,
                        email: true,
                     },
                  },
               },
            },
            survey_response: {
               include: {
                  answers: {
                     include: {
                        question: true,
                     },
                     orderBy: {
                        question: {
                           display_order: 'asc',
                        },
                     },
                  },
               },
            },
         },
         orderBy: {
            date: 'desc',
         },
      });
   }

   // 2. Upload / submit result for booking
   async uploadResult(
      uploaderId: string,
      bookingId: string,
      classification: ResultClassification,
      fileUrl: string | null,
      remark: string | null
   ) {
      // Find booking
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: { equipment: true },
      });

      if (!booking) {
         throw new NotFoundException('Booking not found');
      }

      if (booking.status !== 'COMPLETED') {
         throw new BadRequestException('Results can only be uploaded for COMPLETED bookings');
      }

      // Enforce classification and upload rules
      if (classification === ResultClassification.NON_ISO) {
         if (!fileUrl) {
            throw new BadRequestException('File upload is required for NON-ISO results');
         }
      } else {
         // ISO or INDUSTRIAL
         if (fileUrl) {
            throw new BadRequestException('File upload is not allowed for ISO or INDUSTRIAL results');
         }
         if (!remark || !remark.trim()) {
            throw new BadRequestException('A remark/description is required for ISO and INDUSTRIAL results');
         }
      }

      // Check if a result already exists to know if we are uploading or updating
      const existingResult = await this.prisma.result.findUnique({
         where: { booking_id: bookingId },
      });

      // Create or update result
      const result = await this.prisma.result.upsert({
         where: { booking_id: bookingId },
         update: {
            classification,
            file_url: fileUrl,
            remark,
            uploaded_by: uploaderId,
         },
         create: {
            booking_id: bookingId,
            classification,
            file_url: fileUrl,
            remark,
            uploaded_by: uploaderId,
         },
      });

      // Send in-app and email notification to the user
      const bookingRef = bookingId.substring(0, 8).toUpperCase();

      // Check if a previous RESULT notification was sent to this user,
      // or if the user has already submitted a survey for this booking
      const existingResultNotification = await this.prisma.notification.findFirst({
         where: {
            user_id: booking.user_id,
            type: 'RESULT',
            message: {
               contains: bookingRef,
            },
         },
      });

      const existingSurvey = await this.prisma.surveyResponse.findUnique({
         where: { booking_id: bookingId },
      });

      const isUpdate = !!existingResult || !!existingResultNotification || !!existingSurvey;
      const isConfidential = classification !== ResultClassification.NON_ISO;
      const classificationLabel = classification === ResultClassification.ISO ? 'ISO' : 'Industrial';

      if (isUpdate) {
         // Updated result notification
         let inAppMessage: string;
         let emailContent: string;

         if (isConfidential) {
            if (!existingSurvey) {
               inAppMessage = `Your laboratory result for Booking ID: ${bookingRef}... is ready for release. Please complete the required survey via LIMS portal. Once submitted, the laboratory result (${classificationLabel}) will be sent to you via email due to confidentiality.`;
               emailContent = `Your laboratory result for Booking ID: ${bookingRef}... is ready for release. Please complete the required survey via LIMS portal. Once submitted, the laboratory result (${classificationLabel}) will be sent to you via email due to confidentiality.`;
            } else {
               inAppMessage = `An updated laboratory result for Booking ID: ${bookingRef}... is available. The updated confidential result (${classificationLabel}) will be sent directly to your registered email address.`;
               emailContent = `An updated laboratory result for Booking ID: ${bookingRef}... is available. The updated confidential result (${classificationLabel}) will be sent directly to your registered email address.`;
            }
         } else {
            inAppMessage = `An updated laboratory result for Booking ID: ${bookingRef}… is now available.`;
            emailContent = `An updated laboratory result for Booking ID: ${bookingRef}… is now available in the LIMS portal.`;
         }

         const emailTitle = 'Your Laboratory Result Is Updated';
         const emailSubject = 'LIMS Notification: Your Laboratory Result Is Updated';

         await this.notificationService.createResultNotification(
            booking.user_id,
            inAppMessage,
            emailTitle,
            emailContent,
            emailSubject
         );
      } else {
         // New result notification
         const inAppMessage = isConfidential
            ? `Your laboratory result for Booking ID: ${bookingRef}... is ready for release. Please complete the required survey via LIMS portal. Once submitted, the laboratory result (${classificationLabel}) will be sent to you via email due to confidentiality.`
            : `Your laboratory result for Booking ID: ${bookingRef}… is now available. Complete the survey to access your result.`;
         const emailTitle = 'Your Laboratory Result Is Ready';
         const emailSubject = 'LIMS Notification: Your Laboratory Result Is Ready';
         const emailContent = isConfidential
            ? `Your laboratory result for Booking ID: ${bookingRef}... is ready for release. Please complete the required survey via LIMS portal. Once submitted, the laboratory result (${classificationLabel}) will be sent to you via email due to confidentiality.`
            : `Your laboratory result for Booking ID: ${bookingRef}… is now available. Please complete the survey to access your result.`;

         await this.notificationService.createResultNotification(
            booking.user_id,
            inAppMessage,
            emailTitle,
            emailContent,
            emailSubject
         );
      }

      return result;
   }

   // 3. Delete result (returns the deleted file url for storage cleanup)
   async deleteResult(user: any, resultId: string) {
      const result = await this.prisma.result.findUnique({
         where: { result_id: resultId },
         include: {
            booking: {
               include: {
                  equipment: true,
               },
            },
         },
      });

      if (!result) {
         throw new NotFoundException('Result not found');
      }

      // Authorization check
      if (user.role !== 'SUPER_ADMIN') {
         // Check if this Lab Admin manages the lab of this equipment
         const labAdmin = await this.prisma.labAdmin.findFirst({
            where: {
               user_id: user.user_id,
               lab_id: result.booking.equipment.lab_id,
            },
         });

         if (!labAdmin) {
            throw new ForbiddenException('You do not have permission to delete this result');
         }
      }

      await this.prisma.result.delete({
         where: { result_id: resultId },
      });

      return result.file_url;
   }

   // 4. Access / download result
   async downloadResult(user: any, bookingId: string) {
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: {
            result: {
               include: {
                  uploader: {
                     select: {
                        full_name: true,
                        email: true,
                     },
                  },
               },
            },
            equipment: true,
            survey_response: {
               include: {
                  answers: {
                     include: {
                        question: true,
                     },
                     orderBy: {
                        question: {
                           display_order: 'asc',
                        },
                     },
                  },
               },
            },
         },
      });

      if (!booking) {
         throw new NotFoundException('Booking not found');
      }

      if (!booking.result) {
         throw new NotFoundException('Result has not been uploaded yet for this booking');
      }

      // Authorization check: Super Admin, Lab Admin of the lab, or Booking Owner
      const isOwner = booking.user_id === user.user_id;
      const isAdmin = user.role === 'SUPER_ADMIN';
      let isLabAdmin = false;

      if (user.role === 'LAB_ADMIN') {
         const labAdmin = await this.prisma.labAdmin.findFirst({
            where: {
               user_id: user.user_id,
               lab_id: booking.equipment.lab_id,
            },
         });
         isLabAdmin = !!labAdmin;
      }

      if (!isOwner && !isAdmin && !isLabAdmin) {
         throw new ForbiddenException('You do not have permission to access this result');
      }

      // Check survey requirement: Only external/student users (owners) are required to complete survey
      if (isOwner && !isAdmin && !isLabAdmin) {
         const survey = await this.prisma.surveyResponse.findUnique({
            where: { booking_id: bookingId },
         });

         if (!survey) {
            // survey required
            return { survey_required: true };
         }
      }

      return {
         survey_required: false,
         result: booking.result
            ? {
               ...booking.result,
               survey_response: booking.survey_response,
            }
            : null,
      };
   }
}
