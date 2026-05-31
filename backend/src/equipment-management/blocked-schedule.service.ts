import {
   Injectable,
   NotFoundException,
   ForbiddenException,
   ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type UserPayload = {
   user_id: string;
   role: string;
};

@Injectable()
export class BlockedScheduleService {
   constructor(private prisma: PrismaService) {}

   private async checkAdminAccess(user: UserPayload, equipmentId: string) {
      if (user.role === 'SUPER_ADMIN') {
         return;
      }
      if (user.role === 'LAB_ADMIN') {
         const equipment = await this.prisma.equipment.findUnique({
            where: { equipment_id: equipmentId },
            include: {
               lab: {
                  include: {
                     lab_admins: true,
                  },
               },
            },
         });
         if (!equipment) {
            throw new NotFoundException({ code: 'equipment_not_found' });
         }
         const isAdmin = equipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id);
         if (!isAdmin) {
            throw new ForbiddenException({ code: 'forbidden' });
         }
         return;
      }
      throw new ForbiddenException({ code: 'forbidden' });
   }

   async getBlockedSchedules(equipmentId: string) {
      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: equipmentId },
      });
      if (!equipment) {
         throw new NotFoundException({ code: 'equipment_not_found' });
      }

      return this.prisma.blockedSchedule.findMany({
         where: { equipment_id: equipmentId },
         orderBy: { start_time: 'asc' },
      });
   }

   async createBlockedSchedule(user: UserPayload, equipmentId: string, body: any) {
      await this.checkAdminAccess(user, equipmentId);

      const startTime = new Date(body.start_time);
      const endTime = new Date(body.end_time);

      if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
         throw new ConflictException({ code: 'invalid_time_range' });
      }
      if (startTime >= endTime) {
         throw new ConflictException({ code: 'start_time_after_end_time' });
      }

      // Check overlap
      const overlap = await this.prisma.blockedSchedule.findFirst({
         where: {
            equipment_id: equipmentId,
            OR: [
               {
                  start_time: { lt: endTime },
                  end_time: { gt: startTime },
               },
            ],
         },
      });

      if (overlap) {
         throw new ConflictException({ code: 'blocked_schedule_overlap' });
      }

      return this.prisma.blockedSchedule.create({
         data: {
            equipment_id: equipmentId,
            start_time: startTime,
            end_time: endTime,
            reason: body.reason || null,
         },
      });
   }

   async updateBlockedSchedule(user: UserPayload, equipmentId: string, id: string, body: any) {
      await this.checkAdminAccess(user, equipmentId);

      const block = await this.prisma.blockedSchedule.findUnique({
         where: { block_id: id },
      });
      if (!block) {
         throw new NotFoundException({ code: 'blocked_schedule_not_found' });
      }

      const startTime = body.start_time ? new Date(body.start_time) : block.start_time;
      const endTime = body.end_time ? new Date(body.end_time) : block.end_time;

      if (startTime >= endTime) {
         throw new ConflictException({ code: 'start_time_after_end_time' });
      }

      // Check overlap (excluding the current schedule)
      const overlap = await this.prisma.blockedSchedule.findFirst({
         where: {
            equipment_id: equipmentId,
            block_id: { not: id },
            OR: [
               {
                  start_time: { lt: endTime },
                  end_time: { gt: startTime },
               },
            ],
         },
      });

      if (overlap) {
         throw new ConflictException({ code: 'blocked_schedule_overlap' });
      }

      return this.prisma.blockedSchedule.update({
         where: { block_id: id },
         data: {
            start_time: startTime,
            end_time: endTime,
            reason: body.reason !== undefined ? body.reason : block.reason,
         },
      });
   }

   async deleteBlockedSchedule(user: UserPayload, equipmentId: string, id: string) {
      await this.checkAdminAccess(user, equipmentId);

      const block = await this.prisma.blockedSchedule.findUnique({
         where: { block_id: id },
      });
      if (!block) {
         throw new NotFoundException({ code: 'blocked_schedule_not_found' });
      }

      await this.prisma.blockedSchedule.delete({
         where: { block_id: id },
      });

      return { success: true };
   }
}
