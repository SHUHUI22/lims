import { Injectable, NotFoundException, BadRequestException, ForbiddenException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingStatus, BookingMethod, CreditApplicationStatus, CreditTransactionType, Prisma } from '@prisma/client';

import { NotificationService } from '../notification/notification.service';
import { StorageService } from '../storage/storage.service';

const STUDENT_AND_STAFF_ROLES = ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF'];
const EXPIRED_BOOKING_REMARK = 'Booking session passed before approval.';

@Injectable()
export class BookingService implements OnModuleInit, OnModuleDestroy {
   private expirySweepTimer: ReturnType<typeof setInterval> | null = null;

   constructor(
      private prisma: PrismaService,
      private notificationService: NotificationService,
      private storageService: StorageService,
   ) { }

   async onModuleInit() {
      await this.expireStalePendingBookings();
      this.expirySweepTimer = setInterval(() => {
         void this.expireStalePendingBookings();
      }, 60 * 1000);
   }

   onModuleDestroy() {
      if (this.expirySweepTimer) {
         clearInterval(this.expirySweepTimer);
         this.expirySweepTimer = null;
      }
   }

   private mapEquipment(equipment: any) {
      return {
         equipment_id: equipment.equipment_id,
         equipment_name: equipment.equipment_name,
         tag_number: equipment.tag_number,
         category: equipment.category,
         pic_name: equipment.pic_name,
         pic_email: equipment.pic_email,
         status: equipment.status,
         max_hours_slot: equipment.max_hours_per_booking,
         rate_hour_internal: equipment.rate_per_hour_internal,
         rate_hour_external: equipment.rate_per_hour_external,
         charging_type: equipment.charging_type,
         max_samples_per_day: equipment.max_samples_per_day,
         avg_duration_per_sample: equipment.avg_duration_per_sample,
         rate_sample_internal: equipment.rate_per_sample_internal,
         rate_sample_external: equipment.rate_per_sample_external,
         item_description: equipment.description,
         image_url: equipment.image_url,
         qr_url: equipment.qr_url,
         lab_id: equipment.lab.lab_id,
         lab_name: equipment.lab.lab_name,
         lab_location: equipment.lab.location,
         processing_slots: equipment.processing_slots?.map((ps: any) => ({
            slot_id: ps.slot_id,
            start_time: ps.start_time,
            end_time: ps.end_time,
            max_sample_capacity: ps.max_sample_capacity,
         })) || [],
      };
   }

   // 1. List equipments for booking
   async listEquipments() {
      const equipments = await this.prisma.equipment.findMany({
         include: {
            lab: {
               select: {
                  lab_id: true,
                  lab_name: true,
                  location: true,
               },
            },
            processing_slots: true,
         },
         orderBy: {
            equipment_name: 'asc',
         },
      });

      return equipments.map((eq) => this.mapEquipment(eq));
   }

   // Helper: calculate total approved credit and remaining balance dynamically
   private async getUserCreditSummary(userId: string): Promise<{
      totalApproved: number;
      totalDeducted: number;
      remainingCredit: number;
      pendingHold: number;
      availableCredit: number;
      isExpired: boolean;
      expiredAmount: number;
      validUntil: Date | null;
   }> {
      const approvedApps = await this.prisma.creditApplication.findMany({
         where: {
            user_id: userId,
            status: CreditApplicationStatus.APPROVED,
         },
         include: {
            academic_period: true,
         },
         orderBy: {
            finalized_at: 'desc',
         },
      });

      const totalApprovedFromApps = approvedApps.reduce(
         (sum, app) => sum + Number(app.approved_amount ?? app.requested_amount ?? 0),
         0
      );

      const creditBalanceRecord = await this.prisma.creditBalance.findUnique({
         where: { user_id: userId },
      });

      const totalApproved = Math.max(
         creditBalanceRecord ? Math.max(Number(creditBalanceRecord.total_approved), Number(creditBalanceRecord.balance)) : 0,
         totalApprovedFromApps
      );

      const activeBookings = await this.prisma.booking.findMany({
         where: {
            user_id: userId,
            booking_method: BookingMethod.CREDIT,
            status: {
               in: [BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
            },
         },
      });

      const totalDeducted = activeBookings.reduce((sum, b) => sum + Number(b.cost), 0);
      let remainingCredit = Math.max(totalApproved - totalDeducted, 0);

      // Check expiration
      const latestApprovedApp = approvedApps[0] || null;
      const validUntil = creditBalanceRecord?.valid_until ?? latestApprovedApp?.academic_period?.end_date ?? null;
      let isExpired = false;
      if (validUntil) {
         const endOfDay = new Date(validUntil);
         endOfDay.setHours(23, 59, 59, 999);
         isExpired = new Date().getTime() > endOfDay.getTime();
      }

      // If expired, check if we need to log an EXPIRED transaction and zero out balance
      let expiredAmount = 0;
      if (isExpired) {
         const unexpiredBalance = Number(creditBalanceRecord?.balance ?? remainingCredit);
         if (unexpiredBalance > 0) {
            expiredAmount = unexpiredBalance;
            await this.prisma.creditTransaction.create({
               data: {
                  user_id: userId,
                  transaction_type: CreditTransactionType.EXPIRED,
                  amount: new Prisma.Decimal(unexpiredBalance),
                  balance_before: new Prisma.Decimal(unexpiredBalance),
                  balance_after: new Prisma.Decimal(0),
                  credit_application_id: latestApprovedApp?.credit_application_id,
                  description: `Credit balance expired on ${new Date(validUntil!).toISOString().split('T')[0]}`,
               },
            });
            if (creditBalanceRecord) {
               await this.prisma.creditBalance.update({
                  where: { user_id: userId },
                  data: {
                     balance: new Prisma.Decimal(0),
                  },
               });
            }
         } else {
            const lastExpiredTx = await this.prisma.creditTransaction.findFirst({
               where: {
                  user_id: userId,
                  transaction_type: CreditTransactionType.EXPIRED,
               },
               orderBy: { created_at: 'desc' },
            });
            expiredAmount = lastExpiredTx ? Number(lastExpiredTx.amount) : unexpiredBalance;
         }
         remainingCredit = 0;
      }

      // Pending credit bookings (Credit Hold)
      const pendingBookings = await this.prisma.booking.findMany({
         where: {
            user_id: userId,
            booking_method: BookingMethod.CREDIT,
            status: BookingStatus.PENDING,
         },
      });
      const pendingHold = pendingBookings.reduce((sum, b) => sum + Number(b.cost), 0);
      const availableCredit = Math.max(remainingCredit - pendingHold, 0);

      // Keep creditBalance record synchronized if it exists or if user has approved credits
      const targetBalance = isExpired ? 0 : remainingCredit;
      if (creditBalanceRecord) {
         if (
            Number(creditBalanceRecord.balance) !== targetBalance ||
            Number(creditBalanceRecord.total_used) !== totalDeducted ||
            Number(creditBalanceRecord.total_approved) !== totalApproved
         ) {
            await this.prisma.creditBalance.update({
               where: { user_id: userId },
               data: {
                  balance: new Prisma.Decimal(targetBalance),
                  total_used: new Prisma.Decimal(totalDeducted),
                  total_approved: new Prisma.Decimal(totalApproved),
                  valid_until: validUntil,
               },
            });
         }
      } else if (totalApproved > 0) {
         await this.prisma.creditBalance.create({
            data: {
               user_id: userId,
               balance: new Prisma.Decimal(targetBalance),
               total_approved: new Prisma.Decimal(totalApproved),
               total_used: new Prisma.Decimal(totalDeducted),
               valid_until: validUntil,
            },
         });
      }

      return {
         totalApproved,
         totalDeducted,
         remainingCredit,
         pendingHold,
         availableCredit,
         isExpired,
         expiredAmount,
         validUntil,
      };
   }

   // 2. Fetch credit details
   async getUserCreditDetails(userId: string) {
      await this.expireStalePendingBookings();
      const summary = await this.getUserCreditSummary(userId);
      return {
         credit_balance: summary.totalApproved,
         remaining_credit: summary.remainingCredit,
         pending_hold: summary.pendingHold,
         available_credit: summary.availableCredit,
         is_expired: summary.isExpired,
         expired_amount: summary.expiredAmount,
         valid_until: summary.validUntil,
      };
   }

   private async sendPendingResultUploadNotification(booking: any) {
      try {
         const shortBookingId = booking.booking_id.substring(0, 8).toUpperCase();

         // Deduplication check: prevent multiple notifications for the same booking
         const existingNotification = await this.prisma.notification.findFirst({
            where: {
               message: { contains: `Booking ID: ${shortBookingId}…` },
               type: 'RESULT',
            },
         });
         if (existingNotification) {
            return;
         }

         const userName = booking.user?.full_name || 'User';
         const equipmentName = booking.equipment?.equipment_name || 'Equipment';

         const emailSubject = 'LIMS Notification: Laboratory Result Upload Pending';
         const emailHeaderTitle = 'Laboratory Result Upload Pending';
         const emailContent = `The booking session for ${equipmentName} (Booking ID: ${shortBookingId}…) by ${userName} has completed and is pending laboratory results upload.`;
         const emailFooter = 'You can log in to the LIMS portal to view more details and manage the results.';
         const inAppMessage = `The booking session for ${equipmentName} (Booking ID: ${shortBookingId}…) has been completed and is pending laboratory results upload.`;

         const picEmails = booking.equipment?.pic_email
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
         if (picEmails.length > 0) {
            const matchingAdmins = adminUsers.filter(
               (u: any) => u.email && picEmails.includes(u.email.toLowerCase())
            );

            if (matchingAdmins.length > 0) {
               recipientUserIds = matchingAdmins.map((u: any) => u.user_id);
            } else {
               const picUsers = await this.prisma.user.findMany({
                  where: {
                     email: { in: picEmails, mode: 'insensitive' },
                  },
                  select: { user_id: true },
               });
               if (picUsers.length > 0) {
                  recipientUserIds = picUsers.map((u: any) => u.user_id);
               }
            }
         }

         if (recipientUserIds.length === 0) {
            recipientUserIds = labAdminUserIds;
         }

         recipientUserIds = Array.from(new Set(recipientUserIds));

         for (const adminUserId of recipientUserIds) {
            await this.notificationService.createResultNotification(
               adminUserId,
               {
                  text: inAppMessage,
                  code: 'booking_pending_result_upload',
                  params: { equipment: equipmentName, bookingId: shortBookingId },
               },
               emailHeaderTitle,
               emailContent,
               emailSubject,
               emailFooter
            );
         }
      } catch (notifErr) {
         console.error('Failed to send pending result upload notification:', notifErr);
      }
   }

   private async handlePastApprovedBookings() {
      const now = new Date();
      const pastBookings = await this.prisma.booking.findMany({
         where: {
            status: BookingStatus.APPROVED,
            end_time: { lt: now },
         },
         include: {
            equipment: true,
            user: true,
         },
      });

      if (pastBookings.length === 0) {
         return;
      }

      for (const booking of pastBookings) {
         // Check if user attended and checked in
         const usageLog = await this.prisma.equipmentUsageLog.findFirst({
            where: {
               booking_ref: booking.booking_id,
            },
         });

         if (usageLog) {
            // User checked in: session has completed at end_time
            await this.prisma.booking.update({
               where: { booking_id: booking.booking_id },
               data: {
                  status: BookingStatus.COMPLETED,
               },
            });

            // Send pending result upload notification to responsible PIC / Lab Admin
            await this.sendPendingResultUploadNotification(booking);
         } else {
            // User never checked in: mark as NO_SHOW
            await this.prisma.booking.update({
               where: { booking_id: booking.booking_id },
               data: {
                  status: BookingStatus.NO_SHOW,
               },
            });
         }
      }
   }

   private async expireStalePendingBookings() {
      await this.handlePastApprovedBookings();
      const now = new Date();
      const staleBookings = await this.prisma.booking.findMany({
         where: {
            status: BookingStatus.PENDING,
            start_time: { lt: now },
         },
         select: {
            booking_id: true,
            start_time: true,
         },
      });

      if (staleBookings.length === 0) {
         return;
      }

      await Promise.all(
         staleBookings.map((booking) =>
            this.prisma.booking.update({
               where: { booking_id: booking.booking_id },
               data: {
                  status: BookingStatus.EXPIRED,
                  expired_at: booking.start_time,
                  remark: EXPIRED_BOOKING_REMARK,
               },
            })
         )
      );
   }

   // Helper: calculate available credits dynamically
   private async getUserRemainingCredit(userId: string): Promise<number> {
      const { availableCredit } = await this.getUserCreditSummary(userId);
      return availableCredit;
   }

   // 3. Get equipment availability
   async getEquipmentAvailability(equipmentId: string, startDateStr: string, endDateStr: string) {
      await this.expireStalePendingBookings();
      const start = new Date(startDateStr);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDateStr);
      end.setHours(23, 59, 59, 999);

      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: { processing_slots: true },
      });
      if (!equipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      // Bookings overlapping with the range
      const bookings = await this.prisma.booking.findMany({
         where: {
            equipment_id: equipmentId,
            status: {
               in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
            },
            date: {
               gte: start,
               lte: end,
            },
         },
         select: {
            date: true,
            start_time: true,
            end_time: true,
            status: true,
            num_samples: true,
            processing_slot_id: true,
         },
      });

      // Blocked schedules overlapping with the range
      const blocked = await this.prisma.blockedSchedule.findMany({
         where: {
            equipment_id: equipmentId,
            start_time: { lte: end },
            end_time: { gte: start },
         },
         select: {
            start_time: true,
            end_time: true,
            reason: true,
         },
      });

      return {
         charging_type: equipment.charging_type,
         slots: equipment.charging_type === 'SAMPLE'
            ? equipment.processing_slots.map(s => ({
               slot_id: s.slot_id,
               start_time: s.start_time,
               end_time: s.end_time,
               max_sample_capacity: s.max_sample_capacity,
            }))
            : [],
         bookings: bookings.map((b) => ({
            date: b.date instanceof Date ? b.date.toISOString().split('T')[0] : b.date,
            start_time: b.start_time.toISOString(),
            end_time: b.end_time.toISOString(),
            status: b.status,
            num_samples: b.num_samples,
            processing_slot_id: b.processing_slot_id,
         })),
         blockedSchedules: blocked.map((s) => ({
            start_time: s.start_time.toISOString(),
            end_time: s.end_time.toISOString(),
            reason: s.reason,
         })),
      };
   }

   // 4. Create booking
   async createBooking(
      user: any,
      body: CreateBookingDto,
      files?: { payment_proof?: any[]; supporting_document?: any[] }
   ) {
      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: body.equipment_id },
         include: { lab: true },
      });

      if (!equipment) {
         throw new NotFoundException({ code: 'no_equipment_found' });
      }

      const reqStart = new Date(body.start_time);
      const reqEnd = new Date(body.end_time);

      if (reqStart < new Date()) {
         throw new BadRequestException({ code: 'booking_time_in_past' });
      }

      if (reqEnd <= reqStart) {
         throw new BadRequestException({ code: 'invalid_time_range' });
      }

      // Slot monopoly check and rate determination
      let durationHours = (reqEnd.getTime() - reqStart.getTime()) / (1000 * 60 * 60);

      // Determine rate and cost
      const isInternal = STUDENT_AND_STAFF_ROLES.includes(user.role) || user.role === 'LAB_ADMIN' || user.role === 'SUPER_ADMIN';

      if (isInternal && !body.supervisor?.trim()) {
         throw new BadRequestException({ code: 'supervisor_required' });
      }

      let cost = 0;
      const numSamples = (equipment.charging_type === 'SAMPLE' && body.num_samples)
         ? Number.parseInt(body.num_samples, 10)
         : null;

      if (equipment.charging_type === 'SAMPLE') {
         if (!body.processing_slot_id) {
            throw new BadRequestException({ code: 'processing_slot_required' });
         }
         const slot = await this.prisma.equipmentProcessingSlot.findUnique({
            where: { slot_id: body.processing_slot_id },
         });
         if (!slot || slot.equipment_id !== equipment.equipment_id) {
            throw new BadRequestException({ code: 'invalid_processing_slot' });
         }

         if (!numSamples || numSamples <= 0) {
            throw new BadRequestException({ code: 'num_samples_required' });
         }
         if (numSamples > slot.max_sample_capacity) {
            throw new BadRequestException({ code: 'max_samples_exceeded' });
         }

         const bookingDate = new Date(body.date);
         bookingDate.setHours(0, 0, 0, 0);

         const existingBookings = await this.prisma.booking.findMany({
            where: {
               equipment_id: body.equipment_id,
               date: bookingDate,
               status: {
                  in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
               },
            },
         });

         const totalBookedSamplesToday = existingBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         if (equipment.max_samples_per_day && (totalBookedSamplesToday + numSamples) > equipment.max_samples_per_day) {
            throw new BadRequestException({ code: 'max_samples_per_day_exceeded' });
         }

         const slotBookings = existingBookings.filter(b => b.processing_slot_id === slot.slot_id);
         const totalBookedSamplesInSlot = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         if ((totalBookedSamplesInSlot + numSamples) > slot.max_sample_capacity) {
            throw new BadRequestException({ code: 'slot_capacity_exceeded' });
         }

         // Check that reqStart and reqEnd are within processing slot times
         const startHour = reqStart.getHours();
         const startMin = reqStart.getMinutes();
         const endHour = reqEnd.getHours();
         const endMin = reqEnd.getMinutes();

         const startMinutes = startHour * 60 + startMin;
         const endMinutes = endHour * 60 + endMin;

         const [slotSh, slotSm] = slot.start_time.split(':').map(Number);
         const [slotEh, slotEm] = slot.end_time.split(':').map(Number);

         const slotStartMinutes = slotSh * 60 + slotSm;
         const slotEndMinutes = slotEh * 60 + slotEm;

         if (startMinutes < slotStartMinutes || endMinutes > slotEndMinutes) {
            throw new BadRequestException({ code: 'booking_time_outside_processing_slot' });
         }

         const expectedDuration = numSamples * Number(equipment.avg_duration_per_sample ?? 0);
         const diff = Math.abs(durationHours - expectedDuration);
         if (diff > 0.01) {
            throw new BadRequestException({ code: 'invalid_booking_duration' });
         }

         // Check double-booking time overlap for sample-based too
         await this.assertAvailability(body.equipment_id, reqStart, reqEnd);

         const rate = isInternal
            ? Number(equipment.rate_per_sample_internal ?? 0)
            : Number(equipment.rate_per_sample_external ?? 0);
         cost = numSamples * rate;
      } else {
         // Check double-booking / availability overrides (only for TIME-based)
         await this.assertAvailability(body.equipment_id, reqStart, reqEnd);

         if (equipment.max_hours_per_booking && durationHours > equipment.max_hours_per_booking) {
            throw new BadRequestException({ code: 'max_duration_exceeded' });
         }

         const rate = isInternal
            ? Number(equipment.rate_per_hour_internal ?? 0)
            : Number(equipment.rate_per_hour_external ?? 0);
         cost = durationHours * rate;
      }

      // Handle file uploads
      let paymentProofUrl: string | null = null;
      let supportingDocumentUrl: string | null = null;

      if (files?.payment_proof && files.payment_proof.length > 0) {
         paymentProofUrl = JSON.stringify({
            file_url: `/uploads/bookings/proofs/${files.payment_proof[0].filename}`,
            original_name: files.payment_proof[0].originalname,
         });
      }
      if (files?.supporting_document && files.supporting_document.length > 0) {
         const docItems = files.supporting_document.map((file) => ({
            file_url: `/uploads/bookings/documents/${file.filename}`,
            original_name: file.originalname,
         }));
         supportingDocumentUrl = JSON.stringify(docItems);
      }

      // Payment logic
      if (isInternal) {
         if (body.booking_method === BookingMethod.CREDIT) {
            const remainingCredit = await this.getUserRemainingCredit(user.user_id);
            if (cost > remainingCredit) {
               throw new BadRequestException({ code: 'insufficient_credits' });
            }
         } else {
            // payment proof required
            if (!paymentProofUrl) {
               throw new BadRequestException({ code: 'payment_proof_required' });
            }
         }
      } else {
         // External user must pay via payment proof
         if (body.booking_method !== BookingMethod.PAYMENT_PROOF) {
            throw new BadRequestException({ code: 'external_payment_proof_only' });
         }
         if (!paymentProofUrl) {
            throw new BadRequestException({ code: 'payment_proof_required' });
         }
      }

      const booking = await this.prisma.booking.create({
         data: {
            user_id: user.user_id,
            equipment_id: body.equipment_id,
            date: new Date(body.date),
            start_time: reqStart,
            end_time: reqEnd,
            cost: new Prisma.Decimal(cost),
            booking_method: body.booking_method,
            payment_proof_url: paymentProofUrl,
            supporting_document_url: supportingDocumentUrl,
            project_title: body.project_title,
            supervisor: isInternal ? body.supervisor!.trim() : (body.supervisor?.trim() || 'N/A'),
            status: BookingStatus.PENDING,
            num_samples: numSamples,
            processing_slot_id: equipment.charging_type === 'SAMPLE' ? body.processing_slot_id : null,
         },
         include: {
            equipment: {
               include: { lab: true },
            },
         },
      });

      // Get submitter user info
      const bookingUser = await this.prisma.user.findUnique({
         where: { user_id: user.user_id },
         select: { full_name: true },
      });
      const userName = bookingUser?.full_name || 'A user';

      // Find lab admins managing this lab
      const labAdmins = await this.prisma.labAdmin.findMany({
         where: { lab_id: equipment.lab_id },
         select: { user_id: true },
      });

      const shortBookingId = booking.booking_id.substring(0, 8).toUpperCase();
      const picEmailContent = `A booking application for ${equipment.equipment_name} (Booking ID: ${shortBookingId}…) in ${equipment.lab.lab_name} submitted by ${userName} is awaiting your review.`;
      const picInAppMessage = `Booking application for ${equipment.equipment_name} (Booking ID: ${shortBookingId}…) in ${equipment.lab.lab_name} is awaiting your review.`;

      for (const admin of labAdmins) {
         await this.notificationService.createBookingNotification(
            admin.user_id,
            {
               text: picInAppMessage,
               code: 'booking_awaiting_review',
               params: {
                  equipment: equipment.equipment_name,
                  bookingId: shortBookingId,
                  lab: equipment.lab.lab_name,
               },
            },
            'LIMS Notification: Booking Application Awaiting Your Review',
            'Booking Application Awaiting Review',
            picEmailContent,
            'You can log in to the LIMS portal to view more details or manage the booking applications.'
         );
      }

      return {
         code: 'booking_submitted',
         booking,
      };
   }

   // Helper: assert slot is available
   private async assertAvailability(equipmentId: string, start: Date, end: Date, excludeBookingId?: string) {
      await this.expireStalePendingBookings();
      const overlapWhere: any = {
         equipment_id: equipmentId,
         status: {
            in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
         },
         start_time: { lt: end },
         end_time: { gt: start },
      };

      if (excludeBookingId) {
         overlapWhere.NOT = { booking_id: excludeBookingId };
      }

      const overlaps = await this.prisma.booking.findFirst({
         where: overlapWhere,
      });

      if (overlaps) {
         throw new BadRequestException({ code: 'time_slot_taken' });
      }

      const blocked = await this.prisma.blockedSchedule.findFirst({
         where: {
            equipment_id: equipmentId,
            start_time: { lt: end },
            end_time: { gt: start },
         },
      });

      if (blocked) {
         throw new BadRequestException({ code: 'time_slot_taken' });
      }
   }

   // 5. Modify / Resubmit rejected booking
   async modifyBooking(
      user: any,
      bookingId: string,
      body: CreateBookingDto,
      files?: { payment_proof?: any[]; supporting_document?: any[] }
   ) {
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: { equipment: true },
      });

      if (!booking) {
         throw new NotFoundException({ code: 'no_booking_found' });
      }

      if (booking.user_id !== user.user_id) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      if (booking.status !== BookingStatus.REJECTED) {
         throw new BadRequestException({ code: 'cannot_modify_booking' });
      }

      if (booking.start_time < new Date()) {
         throw new BadRequestException({ code: 'cannot_modify_past_booking' });
      }

      const reqStart = new Date(body.start_time);
      const reqEnd = new Date(body.end_time);

      if (reqStart < new Date()) {
         throw new BadRequestException({ code: 'booking_time_in_past' });
      }

      if (reqEnd <= reqStart) {
         throw new BadRequestException({ code: 'invalid_time_range' });
      }

      // Slot monopoly check and rate determination
      let durationHours = (reqEnd.getTime() - reqStart.getTime()) / (1000 * 60 * 60);

      // Determine rate and cost
      const isInternal = STUDENT_AND_STAFF_ROLES.includes(user.role) || user.role === 'LAB_ADMIN' || user.role === 'SUPER_ADMIN';

      if (isInternal && !body.supervisor?.trim()) {
         throw new BadRequestException({ code: 'supervisor_required' });
      }

      let cost = 0;
      const numSamples = (booking.equipment.charging_type === 'SAMPLE' && body.num_samples)
         ? Number.parseInt(body.num_samples, 10)
         : null;

      if (booking.equipment.charging_type === 'SAMPLE') {
         if (!body.processing_slot_id) {
            throw new BadRequestException({ code: 'processing_slot_required' });
         }
         const slot = await this.prisma.equipmentProcessingSlot.findUnique({
            where: { slot_id: body.processing_slot_id },
         });
         if (!slot || slot.equipment_id !== booking.equipment.equipment_id) {
            throw new BadRequestException({ code: 'invalid_processing_slot' });
         }

         if (!numSamples || numSamples <= 0) {
            throw new BadRequestException({ code: 'num_samples_required' });
         }
         if (numSamples > slot.max_sample_capacity) {
            throw new BadRequestException({ code: 'max_samples_exceeded' });
         }

         const bookingDate = new Date(body.date);
         bookingDate.setHours(0, 0, 0, 0);

         const existingBookings = await this.prisma.booking.findMany({
            where: {
               equipment_id: body.equipment_id,
               date: bookingDate,
               status: {
                  in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
               },
               NOT: {
                  booking_id: bookingId,
               },
            },
         });

         const totalBookedSamplesToday = existingBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         if (booking.equipment.max_samples_per_day && (totalBookedSamplesToday + numSamples) > booking.equipment.max_samples_per_day) {
            throw new BadRequestException({ code: 'max_samples_per_day_exceeded' });
         }

         const slotBookings = existingBookings.filter(b => b.processing_slot_id === slot.slot_id);
         const totalBookedSamplesInSlot = slotBookings.reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
         if ((totalBookedSamplesInSlot + numSamples) > slot.max_sample_capacity) {
            throw new BadRequestException({ code: 'slot_capacity_exceeded' });
         }

         // Check that reqStart and reqEnd are within processing slot times
         const startHour = reqStart.getHours();
         const startMin = reqStart.getMinutes();
         const endHour = reqEnd.getHours();
         const endMin = reqEnd.getMinutes();

         const startMinutes = startHour * 60 + startMin;
         const endMinutes = endHour * 60 + endMin;

         const [slotSh, slotSm] = slot.start_time.split(':').map(Number);
         const [slotEh, slotEm] = slot.end_time.split(':').map(Number);

         const slotStartMinutes = slotSh * 60 + slotSm;
         const slotEndMinutes = slotEh * 60 + slotEm;

         if (startMinutes < slotStartMinutes || endMinutes > slotEndMinutes) {
            throw new BadRequestException({ code: 'booking_time_outside_processing_slot' });
         }

         const expectedDuration = numSamples * Number(booking.equipment.avg_duration_per_sample ?? 0);
         const diff = Math.abs(durationHours - expectedDuration);
         if (diff > 0.01) {
            throw new BadRequestException({ code: 'invalid_booking_duration' });
         }

         // Check double-booking time overlap for sample-based too
         await this.assertAvailability(body.equipment_id, reqStart, reqEnd, bookingId);

         const rate = isInternal
            ? Number(booking.equipment.rate_per_sample_internal ?? 0)
            : Number(booking.equipment.rate_per_sample_external ?? 0);
         cost = numSamples * rate;
      } else {
         // Assert availability excluding this booking (only for TIME-based)
         await this.assertAvailability(body.equipment_id, reqStart, reqEnd, bookingId);

         if (booking.equipment.max_hours_per_booking && durationHours > booking.equipment.max_hours_per_booking) {
            throw new BadRequestException({ code: 'max_duration_exceeded' });
         }

         const rate = isInternal
            ? Number(booking.equipment.rate_per_hour_internal ?? 0)
            : Number(booking.equipment.rate_per_hour_external ?? 0);
         cost = durationHours * rate;
      }

      // Handle file uploads
      let paymentProofUrl = booking.payment_proof_url;
      let supportingDocumentUrl = booking.supporting_document_url;

      if (files?.payment_proof && files.payment_proof.length > 0) {
         this.removeStoredFile(booking.payment_proof_url);
         paymentProofUrl = JSON.stringify({
            file_url: `/uploads/bookings/proofs/${files.payment_proof[0].filename}`,
            original_name: files.payment_proof[0].originalname,
         });
      }
      if (files?.supporting_document && files.supporting_document.length > 0) {
         this.removeSupportingDocuments(booking.supporting_document_url);
         const docItems = files.supporting_document.map((file) => ({
            file_url: `/uploads/bookings/documents/${file.filename}`,
            original_name: file.originalname,
         }));
         supportingDocumentUrl = JSON.stringify(docItems);
      } else if (body.clear_supporting_documents === 'true') {
         this.removeSupportingDocuments(booking.supporting_document_url);
         supportingDocumentUrl = null;
      }

      // Payment logic
      if (isInternal) {
         if (body.booking_method === BookingMethod.CREDIT) {
            const remainingCredit = await this.getUserRemainingCredit(user.user_id);
            // Since this booking was rejected, it is not active. So it is not counted in remaining credit computation.
            if (cost > remainingCredit) {
               throw new BadRequestException({ code: 'insufficient_credits' });
            }
         } else {
            if (!paymentProofUrl) {
               throw new BadRequestException({ code: 'payment_proof_required' });
            }
         }
      } else {
         if (body.booking_method !== BookingMethod.PAYMENT_PROOF) {
            throw new BadRequestException({ code: 'external_payment_proof_only' });
         }
         if (!paymentProofUrl) {
            throw new BadRequestException({ code: 'payment_proof_required' });
         }
      }

      const updated = await this.prisma.booking.update({
         where: { booking_id: bookingId },
         data: {
            equipment_id: body.equipment_id,
            date: new Date(body.date),
            start_time: reqStart,
            end_time: reqEnd,
            cost: new Prisma.Decimal(cost),
            booking_method: body.booking_method,
            payment_proof_url: paymentProofUrl,
            supporting_document_url: supportingDocumentUrl,
            project_title: body.project_title,
            supervisor: isInternal ? body.supervisor!.trim() : (body.supervisor?.trim() || 'N/A'),
            status: BookingStatus.PENDING,
            rejected_at: null,
            remark: null,
            num_samples: numSamples,
            processing_slot_id: booking.equipment.charging_type === 'SAMPLE' ? body.processing_slot_id : null,
         },
      });

      // Get submitter user info
      const bookingUser = await this.prisma.user.findUnique({
         where: { user_id: user.user_id },
         select: { full_name: true },
      });
      const userName = bookingUser?.full_name || 'A user';

      const targetEquipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: updated.equipment_id },
         include: { lab: true },
      });

      if (targetEquipment) {
         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { lab_id: targetEquipment.lab_id },
            select: { user_id: true },
         });

         const shortBookingId = updated.booking_id.substring(0, 8).toUpperCase();
         const picEmailContent = `A booking application for ${targetEquipment.equipment_name} (Booking ID: ${shortBookingId}…) in ${targetEquipment.lab.lab_name} submitted by ${userName} is awaiting your review.`;
         const picInAppMessage = `Booking application for ${targetEquipment.equipment_name} (Booking ID: ${shortBookingId}…) in ${targetEquipment.lab.lab_name} is awaiting your review.`;

         for (const admin of labAdmins) {
            await this.notificationService.createBookingNotification(
               admin.user_id,
               {
                  text: picInAppMessage,
                  code: 'booking_awaiting_review',
                  params: {
                     equipment: targetEquipment.equipment_name,
                     bookingId: shortBookingId,
                     lab: targetEquipment.lab.lab_name,
                  },
               },
               'LIMS Notification: Booking Application Awaiting Your Review',
               'Booking Application Awaiting Review',
               picEmailContent,
               'You can log in to the LIMS portal to view more details or manage the booking applications.'
            );
         }
      }

      return {
         code: 'booking_updated',
         booking: updated,
      };
   }

   // Helper: delete old files
   private removeStoredFile(fileUrl?: string | null) {
      if (!fileUrl) return;
      try {
         const parsed = JSON.parse(fileUrl);
         if (parsed && typeof parsed === 'object') {
            const u = parsed.file_url || parsed.url;
            if (u) {
               this.storageService.deleteFile(u);
               return;
            }
         }
      } catch { }
      this.storageService.deleteFile(fileUrl);
   }

   private removeSupportingDocuments(docUrlOrJson?: string | null) {
      if (!docUrlOrJson) return;
      try {
         const parsed = JSON.parse(docUrlOrJson);
         if (Array.isArray(parsed)) {
            for (const item of parsed) {
               if (typeof item === 'string' && item) {
                  this.storageService.deleteFile(item);
               } else if (item && typeof item === 'object') {
                  const u = item.file_url || item.url;
                  if (u) this.storageService.deleteFile(u);
               }
            }
            return;
         } else if (parsed && typeof parsed === 'object') {
            const u = parsed.file_url || parsed.url;
            if (u) {
               this.storageService.deleteFile(u);
               return;
            }
         }
      } catch { }
      this.storageService.deleteFile(docUrlOrJson);
   }

   // 6. Cancel booking
   async cancelBooking(user: any, bookingId: string) {
      await this.expireStalePendingBookings();
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
      });

      if (!booking) {
         throw new NotFoundException({ code: 'no_booking_found' });
      }

      if (booking.user_id !== user.user_id) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      if (booking.status === BookingStatus.APPROVED) {
         // Enforce 3-day cancellation limit
         const minCancelTime = new Date();
         minCancelTime.setDate(minCancelTime.getDate() + 3);

         if (booking.start_time < minCancelTime) {
            throw new BadRequestException({ code: 'cancellation_too_late' });
         }
      } else if (booking.status === BookingStatus.EXPIRED) {
         throw new BadRequestException({ code: 'booking_expired' });
      }

      const cancelled = await this.prisma.booking.update({
         where: { booking_id: bookingId },
         data: {
            status: BookingStatus.CANCELLED,
            cancelled_at: new Date(),
         },
      });

      // Remove deduction transaction if previously approved CREDIT booking is cancelled
      if (booking.status === BookingStatus.APPROVED && booking.booking_method === BookingMethod.CREDIT) {
         await this.prisma.creditTransaction.deleteMany({
            where: {
               booking_id: bookingId,
               transaction_type: 'DEDUCTION',
            },
         });
      }

      // Get submitter user info
      const bookingUser = await this.prisma.user.findUnique({
         where: { user_id: booking.user_id },
         select: { full_name: true },
      });
      const userName = bookingUser?.full_name || 'A user';

      const bookingWithDetails = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: {
            equipment: {
               include: { lab: true },
            },
         },
      });

      if (bookingWithDetails) {
         // Find lab admins managing this lab
         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { lab_id: bookingWithDetails.equipment.lab_id },
            select: { user_id: true },
         });

         for (const admin of labAdmins) {
            await this.notificationService.createNotification(
               admin.user_id,
               {
                  text: `${userName} has cancelled their booking for ${bookingWithDetails.equipment.equipment_name} in ${bookingWithDetails.equipment.lab.lab_name}`,
                  code: 'booking_cancelled_by_user',
                  params: {
                     user: userName,
                     equipment: bookingWithDetails.equipment.equipment_name,
                     lab: bookingWithDetails.equipment.lab.lab_name,
                  },
               },
               'BOOKING'
            );
         }
      }

      return {
         code: 'booking_cancelled',
         booking: cancelled,
      };
   }

   // 7. Get user booking history
   async getUserBookingHistory(user: any) {
      await this.expireStalePendingBookings();
      const bookings = await this.prisma.booking.findMany({
         where: { user_id: user.user_id },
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
            result: true,
            survey_response: {
               include: {
                  answers: {
                     include: {
                        question: true,
                     },
                  },
               },
            },
         },
         orderBy: {
            submitted_at: 'desc',
         },
      });

      return bookings;
   }

   // 8. Admin: view booking applications
   async getAdminApplications(user: any) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      await this.expireStalePendingBookings();

      const whereClause: any = {};

      if (user.role === 'LAB_ADMIN') {
         const dbUser = await this.prisma.user.findUnique({
            where: { user_id: user.user_id },
            select: { email: true },
         });
         const userEmail = dbUser?.email;

         if (!userEmail) {
            return []; // Safe return if user has no email
         }

         // Get all labs where this user is an active Lab Admin
         const labAdmins = await this.prisma.labAdmin.findMany({
            where: { user_id: user.user_id },
            select: { lab_id: true },
         });
         const managedLabIds = labAdmins.map((la) => la.lab_id);

         if (managedLabIds.length === 0) {
            return []; // If they don't manage any lab, they see nothing
         }

         // Must be assigned as a PIC on the equipment, AND the equipment must belong to a lab they manage
         whereClause.equipment = {
            lab_id: { in: managedLabIds },
            pic_email: { contains: userEmail, mode: 'insensitive' },
         };
      }

      const bookings = await this.prisma.booking.findMany({
         where: {
            ...whereClause,
            status: {
               in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.EXPIRED, BookingStatus.COMPLETED, BookingStatus.NO_SHOW],
            },
         },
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
         },
         orderBy: {
            submitted_at: 'desc',
         },
      });

      return bookings;
   }

   // 9. Admin: approve/reject booking application
   async decideBooking(user: any, bookingId: string, action: 'APPROVE' | 'REJECT', remark?: string) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      await this.expireStalePendingBookings();

      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: {
            equipment: true,
         },
      });

      if (!booking) {
         throw new NotFoundException({ code: 'no_booking_found' });
      }

      if (user.role === 'LAB_ADMIN') {
         const dbUser = await this.prisma.user.findUnique({
            where: { user_id: user.user_id },
            select: { email: true },
         });
         const userEmail = dbUser?.email;

         if (!userEmail) {
            throw new ForbiddenException({ code: 'forbidden' });
         }

         // 1. Double check if this Lab Admin is assigned to the equipment's lab
         const isLabAdminOfLab = await this.prisma.labAdmin.findFirst({
            where: {
               user_id: user.user_id,
               lab_id: booking.equipment.lab_id,
            },
         });

         if (!isLabAdminOfLab) {
            throw new ForbiddenException({ code: 'forbidden' });
         }

         // 2. Check if their email is in the assigned PIC list for this equipment
         const emails = booking.equipment.pic_email
            ? booking.equipment.pic_email.split(',').map((e) => e.trim().toLowerCase())
            : [];

         if (!emails.includes(userEmail.toLowerCase())) {
            throw new ForbiddenException({ code: 'forbidden' });
         }
      }

      if (booking.status !== BookingStatus.PENDING) {
         throw new BadRequestException({ code: 'booking_already_processed' });
      }

      if (action === 'REJECT') {
         if (!remark || !remark.trim()) {
            throw new BadRequestException({ code: 'remark_required' });
         }

         const updated = await this.prisma.booking.update({
            where: { booking_id: bookingId },
            data: {
               status: BookingStatus.REJECTED,
               rejected_at: new Date(),
               remark: remark.trim(),
            },
         });

         const shortBookingId = booking.booking_id.substring(0, 8).toUpperCase();
         const applicantMessage = `Your booking application for ${booking.equipment.equipment_name} (Booking ID: ${shortBookingId}…) has been rejected.`;

         await this.notificationService.createBookingNotification(
            booking.user_id,
            {
               text: applicantMessage,
               code: 'booking_rejected',
               params: { equipment: booking.equipment.equipment_name, bookingId: shortBookingId },
            },
            'LIMS Notification: Your Booking Application Is Rejected',
            'Your Booking Application Is Rejected',
            applicantMessage,
            'You can log in to the LIMS portal to view more details or manage your bookings.'
         );

         return {
            code: 'booking_rejected',
            booking: updated,
         };
      } else if (action === 'APPROVE') {
         // Final check to prevent double-booking right before approval
         await this.assertAvailability(booking.equipment_id, booking.start_time, booking.end_time, bookingId);

         // Validate credit sufficiency before approval for CREDIT bookings
         if (booking.booking_method === BookingMethod.CREDIT && Number(booking.cost) > 0) {
            const creditSummary = await this.getUserCreditSummary(booking.user_id);
            if (creditSummary.remainingCredit < Number(booking.cost)) {
               throw new BadRequestException({
                  code: 'insufficient_credits_for_approval',
                  message: `Applicant has insufficient remaining credit balance (Required: RM ${Number(booking.cost).toFixed(2)}, Available: RM ${creditSummary.remainingCredit.toFixed(2)}).`,
                  required: Number(booking.cost),
                  available: creditSummary.remainingCredit,
               });
            }
         }

         const updated = await this.prisma.booking.update({
            where: { booking_id: bookingId },
            data: {
               status: BookingStatus.APPROVED,
               approved_at: new Date(),
            },
         });

         // Record deduction transaction for CREDIT booking
         if (booking.booking_method === BookingMethod.CREDIT && Number(booking.cost) > 0) {
            const existingTx = await this.prisma.creditTransaction.findFirst({
               where: {
                  booking_id: bookingId,
                  transaction_type: 'DEDUCTION',
               },
            });

            if (!existingTx) {
               const creditSummary = await this.getUserCreditSummary(booking.user_id);
               const balanceAfter = Number(creditSummary.remainingCredit);
               const balanceBefore = balanceAfter + Number(booking.cost);

               await this.prisma.creditTransaction.create({
                  data: {
                     user_id: booking.user_id,
                     transaction_type: 'DEDUCTION',
                     amount: new Prisma.Decimal(Number(booking.cost)),
                     balance_before: new Prisma.Decimal(balanceBefore),
                     balance_after: new Prisma.Decimal(balanceAfter),
                     booking_id: bookingId,
                     description: `Booking - ${booking.equipment?.equipment_name || 'Equipment'}`,
                  },
               });
            }
         }

         const shortBookingId = booking.booking_id.substring(0, 8).toUpperCase();
         const applicantMessage = `Your booking application for ${booking.equipment.equipment_name} (Booking ID: ${shortBookingId}…) has been approved.`;

         await this.notificationService.createBookingNotification(
            booking.user_id,
            {
               text: applicantMessage,
               code: 'booking_approved',
               params: { equipment: booking.equipment.equipment_name, bookingId: shortBookingId },
            },
            'LIMS Notification: Your Booking Application Is Approved',
            'Your Booking Application Is Approved',
            applicantMessage,
            'You can log in to the LIMS portal to view more details or manage your bookings.'
         );

         return {
            code: 'booking_approved',
            booking: updated,
         };
      }

      throw new BadRequestException({ code: 'invalid_action' });
   }

   async deleteBooking(user: any, bookingId: string) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'LAB_ADMIN') {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: {
            equipment: true,
         },
      });

      if (!booking) {
         throw new NotFoundException({ code: 'no_booking_found' });
      }

      if (user.role === 'LAB_ADMIN') {
         const dbUser = await this.prisma.user.findUnique({
            where: { user_id: user.user_id },
            select: { email: true },
         });
         const userEmail = dbUser?.email;

         if (!userEmail) {
            throw new ForbiddenException({ code: 'forbidden' });
         }

         // 1. Double check if this Lab Admin is assigned to the equipment's lab
         const isLabAdminOfLab = await this.prisma.labAdmin.findFirst({
            where: {
               user_id: user.user_id,
               lab_id: booking.equipment.lab_id,
            },
         });

         if (!isLabAdminOfLab) {
            throw new ForbiddenException({ code: 'forbidden' });
         }

         // 2. Check if their email is in the assigned PIC list for this equipment
         const emails = booking.equipment.pic_email
            ? booking.equipment.pic_email.split(',').map((e) => e.trim().toLowerCase())
            : [];

         if (!emails.includes(userEmail.toLowerCase())) {
            throw new ForbiddenException({ code: 'forbidden' });
         }
      }

      // Clean up files if they exist
      this.removeStoredFile(booking.payment_proof_url);
      this.removeSupportingDocuments(booking.supporting_document_url);

      // Delete any credit transactions referencing this booking first
      await this.prisma.creditTransaction.deleteMany({
         where: { booking_id: bookingId },
      });

      // Delete any equipment usage logs referencing this booking
      await this.prisma.equipmentUsageLog.deleteMany({
         where: { booking_ref: bookingId },
      });

      await this.prisma.booking.delete({
         where: { booking_id: bookingId },
      });

      return { success: true };
   }

   async checkIn(user: any, equipmentId: string, token?: string) {
      const now = new Date();

      const booking = await this.prisma.booking.findFirst({
         where: {
            equipment_id: equipmentId,
            user_id: user.user_id,
            status: { in: [BookingStatus.APPROVED, BookingStatus.COMPLETED] },
            start_time: { lte: now },
            end_time: { gte: now },
         },
         include: {
            equipment: true,
            user: true,
         },
      });

      if (!booking) {
         throw new BadRequestException({
            code: 'no_active_booking',
            message: 'You do not have an approved booking for this equipment during this time slot.',
         });
      }

      if (booking.equipment.qr_token && booking.equipment.qr_token !== token) {
         throw new BadRequestException({
            code: 'invalid_qr_code',
            message: 'Outdated or invalid QR code scanned. Please scan the updated QR code printed on the machine.',
         });
      }

      if (booking.status === BookingStatus.COMPLETED) {
         throw new BadRequestException({
            code: 'already_checked_in',
            message: 'You have already checked in and logged usage for this booking.',
         });
      }

      // Check if already checked in
      const existingLog = await this.prisma.equipmentUsageLog.findFirst({
         where: {
            equipment_id: equipmentId,
            booking_ref: booking.booking_id,
         },
      });

      if (existingLog) {
         throw new BadRequestException({
            code: 'already_checked_in',
            message: 'You have already checked in and logged usage for this booking.',
         });
      }

      // Calculate duration
      const durationMs = booking.end_time.getTime() - booking.start_time.getTime();
      const durationHours = durationMs / (1000 * 60 * 60);
      const durationStr = `${durationHours.toFixed(1)} hours`;

      // Create EquipmentUsageLog
      const log = await this.prisma.equipmentUsageLog.create({
         data: {
            equipment_id: equipmentId,
            booking_ref: booking.booking_id,
            user_name: booking.user.full_name || 'User',
            date: booking.start_time,
            duration: durationStr,
            actual_check_in_at: now,
         },
      });

      // Attendance confirmed and logged.
      // Booking remains active until end_time, when it will be marked COMPLETED and notify the PIC.

      return {
         code: 'check_in_success',
         message: 'Attendance confirmed and usage logged successfully.',
         log,
         booking: {
            booking_id: booking.booking_id,
            equipment_name: booking.equipment.equipment_name,
            start_time: booking.start_time,
            end_time: booking.end_time,
         },
      };
   }

   async getCheckInStatus(user: any, equipmentId: string, token?: string) {
      const now = new Date();

      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
         include: { lab: true },
      });

      if (!equipment) {
         throw new NotFoundException({
            code: 'equipment_not_found',
            message: 'Equipment not found.',
         });
      }

      if (equipment.qr_token && equipment.qr_token !== token) {
         throw new BadRequestException({
            code: 'invalid_qr_code',
            message: 'Outdated or invalid QR code scanned. Please scan the updated QR code printed on the machine.',
         });
      }

      // Find active approved or completed booking for the current user and equipment
      const booking = await this.prisma.booking.findFirst({
         where: {
            equipment_id: equipmentId,
            user_id: user.user_id,
            status: { in: [BookingStatus.APPROVED, BookingStatus.COMPLETED] },
            start_time: { lte: now },
            end_time: { gte: now },
         },
      });

      if (!booking) {
         return {
            status: 'NO_ACTIVE_BOOKING',
            equipment: {
               equipment_name: equipment.equipment_name,
               lab_name: equipment.lab?.lab_name,
               lab_location: equipment.lab?.location,
            },
         };
      }

      // Check if already checked in
      const existingLog = await this.prisma.equipmentUsageLog.findFirst({
         where: {
            equipment_id: equipmentId,
            booking_ref: booking.booking_id,
         },
      });

      if (existingLog) {
         return {
            status: 'ALREADY_CHECKED_IN',
            equipment: {
               equipment_name: equipment.equipment_name,
               lab_name: equipment.lab?.lab_name,
               lab_location: equipment.lab?.location,
            },
            booking: {
               booking_id: booking.booking_id,
               start_time: booking.start_time,
               end_time: booking.end_time,
            },
            log: {
               date: existingLog.date,
               duration: existingLog.duration,
               actual_check_in_at: existingLog.actual_check_in_at,
            },
         };
      }

      return {
         status: 'VALID_BOOKING',
         equipment: {
            equipment_name: equipment.equipment_name,
            lab_name: equipment.lab?.lab_name,
            lab_location: equipment.lab?.location,
         },
         booking: {
            booking_id: booking.booking_id,
            start_time: booking.start_time,
            end_time: booking.end_time,
         },
      };
   }

   async getBookingDetails(user: any, bookingId: string) {
      const booking = await this.prisma.booking.findUnique({
         where: { booking_id: bookingId },
         include: {
            user: {
               include: {
                  role: true,
               },
            },
            equipment: {
               include: {
                  lab: true,
               },
            },
         },
      });

      if (!booking) {
         throw new NotFoundException({
            code: 'booking_not_found',
            message: 'Booking not found.',
         });
      }

      const isOwner = booking.user_id === user.user_id;
      const isAdmin = ['LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'].includes(user.role);

      if (!isOwner && !isAdmin) {
         throw new ForbiddenException({
            code: 'forbidden',
            message: 'You are not authorized to view this booking.',
         });
      }

      return booking;
   }
}

