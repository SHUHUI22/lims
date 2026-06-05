import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationService {
   constructor(private prisma: PrismaService) {}

   async createNotification(userId: string, message: string, type = 'BOOKING') {
      return this.prisma.notification.create({
         data: {
            user_id: userId,
            message,
            type,
            is_read: false,
         },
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
}
