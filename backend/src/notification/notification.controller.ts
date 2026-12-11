import { Controller, Get, Patch, Delete, Param, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NotificationService } from './notification.service';

@Controller('notifications')
@UseGuards(AuthGuard('jwt'))
export class NotificationController {
   constructor(private notificationService: NotificationService) {}

   @Get()
   async getNotifications(@Req() req: any) {
      return this.notificationService.getNotifications(req.user.user_id);
   }

   @Patch('read-all')
   async markAllAsRead(@Req() req: any) {
      await this.notificationService.markAllAsRead(req.user.user_id);
      return { success: true };
   }

   @Patch(':id/read')
   async markAsRead(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
      return this.notificationService.markAsRead(id, req.user.user_id);
   }

   @Delete('clear-all')
   async clearAll(@Req() req: any) {
      await this.notificationService.clearAll(req.user.user_id);
      return { success: true };
   }

   @Delete(':id')
   async deleteNotification(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
      await this.notificationService.deleteNotification(id, req.user.user_id);
      return { success: true };
   }
}
