import { Injectable, NotFoundException, BadRequestException, ForbiddenException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingStatus, BookingMethod, Prisma } from '@prisma/client';
import { join } from 'path';
import { existsSync, rmSync } from 'fs';

import { NotificationService } from '../notification/notification.service';

const STUDENT_AND_STAFF_ROLES = ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF'];
const EXPIRED_BOOKING_REMARK = 'Booking session passed before approval.';

@Injectable()
export class BookingService implements OnModuleInit, OnModuleDestroy {
   private expirySweepTimer: ReturnType<typeof setInterval> | null = null;

   constructor(
      private prisma: PrismaService,
      private notificationService: NotificationService,
   ) {}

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
         item_description: equipment.description,
         image_url: equipment.image_url,
         qr_url: equipment.qr_url,
         lab_id: equipment.lab.lab_id,
         lab_name: equipment.lab.lab_name,
         lab_location: equipment.lab.location,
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
         },
         orderBy: {
            equipment_name: 'asc',
         },
      });

      return equipments.map((eq) => this.mapEquipment(eq));
   }

   // 2. Fetch credit details
   async getUserCreditDetails(userId: string) {
      await this.expireStalePendingBookings();
      const remainingCredit = await this.getUserRemainingCredit(userId);
      return {
         credit_balance: 500.0,
         remaining_credit: remainingCredit,
      };
   }

   private async expireStalePendingBookings() {
      const now = new Date();
      const staleBookings = await this.prisma.booking.findMany({
         where: {
            status: BookingStatus.PENDING,
            end_time: { lt: now },
         },
         select: {
            booking_id: true,
            end_time: true,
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
                  expired_at: booking.end_time,
                  remark: EXPIRED_BOOKING_REMARK,
               },
            })
         )
      );
   }

   // Helper: calculate remaining credits dynamically
   private async getUserRemainingCredit(userId: string): Promise<number> {
      const activeBookings = await this.prisma.booking.findMany({
         where: {
            user_id: userId,
            booking_method: BookingMethod.CREDIT,
            status: {
               in: [BookingStatus.APPROVED],
            },
         },
      });

      const totalDeducted = activeBookings.reduce((sum, b) => sum + Number(b.cost), 0);
      return Math.max(500.0 - totalDeducted, 0);
   }

   // 3. Get equipment availability
   async getEquipmentAvailability(equipmentId: string, startDateStr: string, endDateStr: string) {
      await this.expireStalePendingBookings();
      const start = new Date(startDateStr);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDateStr);
      end.setHours(23, 59, 59, 999);

      // Bookings overlapping with the range
      const bookings = await this.prisma.booking.findMany({
         where: {
            equipment_id: equipmentId,
            status: {
               in: [BookingStatus.PENDING, BookingStatus.APPROVED],
            },
            start_time: { lte: end },
            end_time: { gte: start },
         },
         select: {
            start_time: true,
            end_time: true,
            status: true,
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
         bookings: bookings.map((b) => ({
            start_time: b.start_time.toISOString(),
            end_time: b.end_time.toISOString(),
            status: b.status,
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

      // Slot monopoly check
      const durationHours = (reqEnd.getTime() - reqStart.getTime()) / (1000 * 60 * 60);
      if (equipment.max_hours_per_booking && durationHours > equipment.max_hours_per_booking) {
         throw new BadRequestException({ code: 'max_duration_exceeded' });
      }

      // Check double-booking / availability overrides
      await this.assertAvailability(body.equipment_id, reqStart, reqEnd);

      // Determine rate and cost
      const isInternal = STUDENT_AND_STAFF_ROLES.includes(user.role) || user.role === 'LAB_ADMIN' || user.role === 'SUPER_ADMIN';
      const rate = isInternal
         ? Number(equipment.rate_per_hour_internal ?? 0)
         : Number(equipment.rate_per_hour_external ?? 0);
      const cost = durationHours * rate;

      // Handle file uploads
      let paymentProofUrl: string | null = null;
      let supportingDocumentUrl: string | null = null;

      if (files?.payment_proof && files.payment_proof.length > 0) {
         paymentProofUrl = `/uploads/bookings/proofs/${files.payment_proof[0].filename}`;
      }
      if (files?.supporting_document && files.supporting_document.length > 0) {
         supportingDocumentUrl = `/uploads/bookings/documents/${files.supporting_document[0].filename}`;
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
            supervisor: body.supervisor,
            status: BookingStatus.PENDING,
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

      for (const admin of labAdmins) {
         await this.notificationService.createNotification(
            admin.user_id,
            `Incoming booking application for ${equipment.equipment_name} in ${equipment.lab.lab_name} by ${userName}`,
            'BOOKING'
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
            in: [BookingStatus.PENDING, BookingStatus.APPROVED],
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

      // Slot monopoly check
      const durationHours = (reqEnd.getTime() - reqStart.getTime()) / (1000 * 60 * 60);
      if (booking.equipment.max_hours_per_booking && durationHours > booking.equipment.max_hours_per_booking) {
         throw new BadRequestException({ code: 'max_duration_exceeded' });
      }

      // Assert availability excluding this booking
      await this.assertAvailability(body.equipment_id, reqStart, reqEnd, bookingId);

      // Determine rate and cost
      const isInternal = STUDENT_AND_STAFF_ROLES.includes(user.role) || user.role === 'LAB_ADMIN' || user.role === 'SUPER_ADMIN';
      const rate = isInternal
         ? Number(booking.equipment.rate_per_hour_internal ?? 0)
         : Number(booking.equipment.rate_per_hour_external ?? 0);
      const cost = durationHours * rate;

      // Handle file uploads
      let paymentProofUrl = booking.payment_proof_url;
      let supportingDocumentUrl = booking.supporting_document_url;

      if (files?.payment_proof && files.payment_proof.length > 0) {
         this.removeStoredFile(booking.payment_proof_url);
         paymentProofUrl = `/uploads/bookings/proofs/${files.payment_proof[0].filename}`;
      }
      if (files?.supporting_document && files.supporting_document.length > 0) {
         this.removeStoredFile(booking.supporting_document_url);
         supportingDocumentUrl = `/uploads/bookings/documents/${files.supporting_document[0].filename}`;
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
            supervisor: body.supervisor,
            status: BookingStatus.PENDING,
            rejected_at: null,
            remark: null,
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

         for (const admin of labAdmins) {
            await this.notificationService.createNotification(
               admin.user_id,
               `Incoming booking application for ${targetEquipment.equipment_name} in ${targetEquipment.lab.lab_name} by ${userName}`,
               'BOOKING'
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
      const relativePath = fileUrl.startsWith('/') ? fileUrl.slice(1) : fileUrl;
      const absolutePath = join(process.cwd(), relativePath);
      if (existsSync(absolutePath)) {
         try {
            rmSync(absolutePath, { force: true });
         } catch (e) {
            console.error('Failed to remove file:', absolutePath, e);
         }
      }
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
               `${userName} has cancelled their booking for ${bookingWithDetails.equipment.equipment_name} in ${bookingWithDetails.equipment.lab.lab_name}`,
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
               in: [BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.EXPIRED],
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

         await this.notificationService.createNotification(
            booking.user_id,
            `Your booking application for ${booking.equipment.equipment_name} has been REJECTED`,
            'BOOKING'
         );

         return {
            code: 'booking_rejected',
            booking: updated,
         };
      } else if (action === 'APPROVE') {
         // Final check to prevent double-booking right before approval
         await this.assertAvailability(booking.equipment_id, booking.start_time, booking.end_time, bookingId);

         const updated = await this.prisma.booking.update({
            where: { booking_id: bookingId },
            data: {
               status: BookingStatus.APPROVED,
               approved_at: new Date(),
            },
         });

         await this.notificationService.createNotification(
            booking.user_id,
            `Your booking application for ${booking.equipment.equipment_name} has been APPROVED`,
            'BOOKING'
         );

         return {
            code: 'booking_approved',
            booking: updated,
         };
      }

      throw new BadRequestException({ code: 'invalid_action' });
   }
}
