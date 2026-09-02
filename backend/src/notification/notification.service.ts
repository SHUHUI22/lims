import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class NotificationService {
   constructor(
      private prisma: PrismaService,
      private mailerService: MailerService
   ) {}

   async createNotification(userId: string, message: string, type = 'BOOKING') {
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            message,
            type,
            is_read: false,
         },
      });

      // Try sending the email asynchronously (non-blocking)
      this.sendNotificationEmail(userId, message).catch((err) => {
         console.error('Failed to send notification email:', err);
      });

      return dbNotification;
   }

   // Create result notification with custom email title and content
   async createResultNotification(userId: string, inAppMessage: string, emailTitle: string, emailContent: string) {
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            message: inAppMessage,
            type: 'RESULT',
            is_read: false,
         },
      });

      // Try sending the email asynchronously (non-blocking)
      this.sendResultNotificationEmail(userId, emailTitle, emailContent).catch((err) => {
         console.error('Failed to send result notification email:', err);
      });

      return dbNotification;
   }

   private async sendNotificationEmail(userId: string, message: string) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         select: { email: true, full_name: true },
      });

      if (!user || !user.email) {
         return;
      }

      await this.mailerService.sendMail({
         to: user.email,
         subject: `LIMS Notification: ${message.length > 40 ? message.substring(0, 40) + '...' : message}`,
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 0.5px;">LIMS Notification</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${user.full_name}</strong>,</p>
                  <p style="font-size: 15px; background-color: #f5f7fa; border-left: 4px solid #0d47a1; padding: 15px; border-radius: 0 4px 4px 0; margin: 20px 0;">
                     ${message}
                  </p>
                  <p style="font-size: 14px; margin-bottom: 0;">You can log in to the LIMS portal to view more details and manage your laboratory activities.</p>
                  <div style="margin-top: 25px; text-align: center;">
                     <a href="${(process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim()}" target="_blank" style="background-color: #0d47a1; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: bold; border-radius: 6px; display: inline-block; transition: background-color 0.2s;">
                        Go to LIMS Portal
                     </a>
                  </div>
               </div>
               <div style="background-color: #f5f5f5; padding: 15px; text-align: center; border-top: 1px solid #e0e0e0; font-size: 12px; color: #777777;">
                  <p style="margin: 0;">This is an automated notification from the Laboratory Information Management System (LIMS).</p>
                  <p style="margin: 5px 0 0 0;">Please do not reply directly to this email.</p>
               </div>
            </div>
         `,
      });
   }

   private async sendResultNotificationEmail(userId: string, emailTitle: string, emailContent: string) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         select: { email: true, full_name: true },
      });

      if (!user || !user.email) {
         return;
      }

      await this.mailerService.sendMail({
         to: user.email,
         subject: `LIMS: ${emailTitle}`,
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 0.5px;">${emailTitle}</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${user.full_name}</strong>,</p>
                  <p style="font-size: 15px; background-color: #f5f7fa; border-left: 4px solid #0d47a1; padding: 15px; border-radius: 0 4px 4px 0; margin: 20px 0;">
                     ${emailContent}
                  </p>
                  <p style="font-size: 14px; margin-bottom: 0;">You can log in to the LIMS portal to view more details and manage your laboratory activities.</p>
                  <div style="margin-top: 25px; text-align: center;">
                     <a href="${(process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim()}" target="_blank" style="background-color: #0d47a1; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: bold; border-radius: 6px; display: inline-block; transition: background-color 0.2s;">
                        Go to LIMS Portal
                     </a>
                  </div>
               </div>
               <div style="background-color: #f5f5f5; padding: 15px; text-align: center; border-top: 1px solid #e0e0e0; font-size: 12px; color: #777777;">
                  <p style="margin: 0;">This is an automated notification from the Laboratory Information Management System (LIMS).</p>
                  <p style="margin: 5px 0 0 0;">Please do not reply directly to this email.</p>
               </div>
            </div>
         `,
      });
   }


   async getNotifications(userId: string) {
      return this.prisma.notification.findMany({
         where: { user_id: userId },
         orderBy: { created_at: 'desc' },
      });
   }

   async markAsRead(notificationId: string, userId: string) {
      const notification = await this.prisma.notification.findFirst({
         where: { notification_id: notificationId, user_id: userId },
      });

      if (!notification) {
         throw new NotFoundException({ code: 'notification_not_found' });
      }

      return this.prisma.notification.update({
         where: { notification_id: notificationId },
         data: { is_read: true },
      });
   }

   async markAllAsRead(userId: string) {
      return this.prisma.notification.updateMany({
         where: { user_id: userId, is_read: false },
         data: { is_read: true },
      });
   }

   async deleteNotification(notificationId: string, userId: string) {
      const notification = await this.prisma.notification.findFirst({
         where: { notification_id: notificationId, user_id: userId },
      });

      if (!notification) {
         throw new NotFoundException({ code: 'notification_not_found' });
      }

      return this.prisma.notification.delete({
         where: { notification_id: notificationId },
      });
   }

   async clearAll(userId: string) {
      return this.prisma.notification.deleteMany({
         where: { user_id: userId },
      });
   }
}
