import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '@nestjs-modules/mailer';

/**
 * In-app notification text. `code` and `params` let the frontend show it in the
 * user's language (`notification.<code>` in en.json / bm.json); `text` is the
 * English version, stored as `message` and used when the code has no translation.
 */
export type InAppMessage = { text: string; code: string; params?: Record<string, string | number> };

const messageColumns = (m: string | InAppMessage) =>
   typeof m === 'string'
      ? { message: m }
      : { message: m.text, message_code: m.code, message_params: m.params ?? {} };

@Injectable()
export class NotificationService {
   constructor(
      private prisma: PrismaService,
      private mailerService: MailerService
   ) {}

   async createNotification(userId: string, inAppMessage: string | InAppMessage, type = 'BOOKING') {
      const message = typeof inAppMessage === 'string' ? inAppMessage : inAppMessage.text;
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            ...messageColumns(inAppMessage),
            type,
            is_read: false,
         },
      });

      this.sendNotificationEmail(userId, message).catch((err) => {
         console.error('Failed to send notification email:', err);
      });

      return dbNotification;
   }

   // Create result notification with custom email title and content
   async createResultNotification(
      userId: string,
      inAppMessage: string | InAppMessage,
      emailTitle: string,
      emailContent: string,
      emailSubject?: string,
      footerText?: string
   ) {
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            ...messageColumns(inAppMessage),
            type: 'RESULT',
            is_read: false,
         },
      });

      this.sendResultNotificationEmail(userId, emailTitle, emailContent, emailSubject, footerText).catch((err) => {
         console.error('Failed to send result notification email:', err);
      });

      return dbNotification;
   }

   // Create credit notification with custom email title and content
   async createCreditNotification(
      userId: string,
      inAppMessage: string | InAppMessage,
      emailSubject: string,
      emailContent: string,
      footerText?: string
   ) {
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            ...messageColumns(inAppMessage),
            type: 'CREDIT',
            is_read: false,
         },
      });

      this.sendCreditNotificationEmail(userId, emailSubject, emailContent, footerText).catch((err) => {
         console.error('Failed to send credit notification email:', err);
      });

      return dbNotification;
   }

   // Create booking notification with custom email title, content, and footer
   async createBookingNotification(
      userId: string,
      inAppMessage: string | InAppMessage,
      emailSubject: string,
      emailHeaderTitle: string,
      emailContent: string,
      footerText?: string
   ) {
      const dbNotification = await this.prisma.notification.create({
         data: {
            user_id: userId,
            ...messageColumns(inAppMessage),
            type: 'BOOKING',
            is_read: false,
         },
      });

      this.sendBookingNotificationEmail(
         userId,
         emailSubject,
         emailHeaderTitle,
         emailContent,
         footerText
      ).catch((err) => {
         console.error('Failed to send booking notification email:', err);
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

      console.log(`\n📬 [DEV NOTIFICATION EMAIL DISPATCHED]`);
      console.log(`   To: ${user.email} (${user.full_name})`);
      console.log(`   Subject: LIMS Notification: ${message.length > 40 ? message.substring(0, 40) + '...' : message}`);
      console.log(`   Message: ${message}\n`);

      const mailUser = process.env.MAIL_USER || 'fyplims@gmail.com';

      await this.mailerService.sendMail({
         from: `"fyplims" <${mailUser}>`,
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

   private async sendResultNotificationEmail(
      userId: string,
      emailTitle: string,
      emailContent: string,
      emailSubject?: string,
      footerText?: string
   ) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         select: { email: true, full_name: true },
      });

      if (!user || !user.email) {
         return;
      }

      const subject = emailSubject || `LIMS Notification: ${emailTitle}`;
      const footer = footerText || 'You can log in to the LIMS portal to view more details and access your result.';

      console.log(`\n📬 [DEV RESULT EMAIL DISPATCHED]`);
      console.log(`   To: ${user.email} (${user.full_name})`);
      console.log(`   Subject: ${subject}`);
      console.log(`   Header: ${emailTitle}`);
      console.log(`   Content: ${emailContent}\n`);

      const mailUser = process.env.MAIL_USER || 'fyplims@gmail.com';

      await this.mailerService.sendMail({
         from: `"fyplims" <${mailUser}>`,
         to: user.email,
         subject,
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
                  <p style="font-size: 14px; margin-bottom: 0;">${footer}</p>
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

   async sendDirectResultNotificationEmail(
      toEmail: string,
      recipientName: string,
      emailTitle: string,
      emailContent: string,
      emailSubject?: string,
      footerText?: string
   ) {
      if (!toEmail) return;

      const subject = emailSubject || `LIMS Notification: ${emailTitle}`;
      const footer = footerText || 'You can log in to the LIMS portal to view more details and manage the results.';

      console.log(`\n📬 [DEV DIRECT RESULT EMAIL DISPATCHED]`);
      console.log(`   To: ${toEmail} (${recipientName})`);
      console.log(`   Subject: ${subject}`);
      console.log(`   Header: ${emailTitle}`);
      console.log(`   Content: ${emailContent}\n`);

      const mailUser = process.env.MAIL_USER || 'fyplims@gmail.com';

      await this.mailerService.sendMail({
         from: `"fyplims" <${mailUser}>`,
         to: toEmail,
         subject,
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 0.5px;">${emailTitle}</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${recipientName}</strong>,</p>
                  <p style="font-size: 15px; background-color: #f5f7fa; border-left: 4px solid #0d47a1; padding: 15px; border-radius: 0 4px 4px 0; margin: 20px 0;">
                     ${emailContent}
                  </p>
                  <p style="font-size: 14px; margin-bottom: 0;">${footer}</p>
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
      }).catch((err) => {
         console.error('Failed to send direct result notification email:', err);
      });
   }

   private async sendCreditNotificationEmail(
      userId: string,
      emailSubject: string,
      emailContent: string,
      footerText?: string
   ) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         select: { email: true, full_name: true },
      });

      if (!user || !user.email) {
         return;
      }

      console.log(`\n📬 [DEV CREDIT NOTIFICATION EMAIL DISPATCHED]`);
      console.log(`   To: ${user.email} (${user.full_name})`);
      console.log(`   Subject: ${emailSubject}`);
      console.log(`   Content: ${emailContent}\n`);

      const emailHeading = emailSubject.replace(/^LIMS Notification:\s*/i, '');
      const mailUser = process.env.MAIL_USER || 'fyplims@gmail.com';

      await this.mailerService.sendMail({
         from: `"fyplims" <${mailUser}>`,
         to: user.email,
         subject: emailSubject,
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px;">${emailHeading}</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${user.full_name}</strong>,</p>
                  <p style="font-size: 15px; background-color: #f5f7fa; border-left: 4px solid #0d47a1; padding: 15px; border-radius: 0 4px 4px 0; margin: 20px 0;">
                     ${emailContent}
                  </p>
                  <p style="font-size: 14px; margin-bottom: 0;">${footerText || 'You can log in to the LIMS portal to view more details and manage credit applications.'}</p>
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

   private async sendBookingNotificationEmail(
      userId: string,
      emailSubject: string,
      emailHeaderTitle: string,
      emailContent: string,
      footerText?: string
   ) {
      const user = await this.prisma.user.findUnique({
         where: { user_id: userId },
         select: { email: true, full_name: true },
      });

      if (!user || !user.email) {
         return;
      }

      console.log(`\n📬 [DEV BOOKING NOTIFICATION EMAIL DISPATCHED]`);
      console.log(`   To: ${user.email} (${user.full_name})`);
      console.log(`   Subject: ${emailSubject}`);
      console.log(`   Header: ${emailHeaderTitle}`);
      console.log(`   Content: ${emailContent}\n`);

      const mailUser = process.env.MAIL_USER || 'fyplims@gmail.com';
      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').split(',')[0].trim();

      await this.mailerService.sendMail({
         from: `"fyplims" <${mailUser}>`,
         to: user.email,
         subject: emailSubject,
         html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0,0,0,0.05);">
               <div style="background-color: #0d47a1; padding: 24px; text-align: center;">
                  <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px;">${emailHeaderTitle}</h1>
                  <p style="color: #ffca28; margin: 5px 0 0 0; font-size: 14px; font-weight: 600;">Research Facility Centre</p>
               </div>
               <div style="padding: 30px; background-color: #ffffff; color: #333333; line-height: 1.6;">
                  <p style="font-size: 16px; margin-top: 0;">Hello <strong>${user.full_name}</strong>,</p>
                  <p style="font-size: 15px; background-color: #f5f7fa; border-left: 4px solid #0d47a1; padding: 15px; border-radius: 0 4px 4px 0; margin: 20px 0;">
                     ${emailContent}
                  </p>
                  <p style="font-size: 14px; margin-bottom: 0;">${footerText || 'You can log in to the LIMS portal to view more details or manage your bookings.'}</p>
                  <div style="margin-top: 25px; text-align: center;">
                     <a href="${frontendUrl}" target="_blank" style="background-color: #0d47a1; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: bold; border-radius: 6px; display: inline-block; transition: background-color 0.2s;">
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
