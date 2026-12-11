import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertNotBefore, toDateString } from './date.utils';

@Injectable()
export class BreakdownService {
   constructor(private prisma: PrismaService) {}

   async getHistory(equipmentId: string) {
      const history = await this.prisma.breakdownRecord.findMany({
         where: { equipment_id: equipmentId },
         orderBy: { date_reported: 'desc' },
      });

      return history.map((item) => ({
         ...item,
         date_reported: toDateString(item.date_reported),
         resolved_date: item.resolved_date ? toDateString(item.resolved_date) : null,
      }));
   }

   async createRecord(equipmentId: string, body: any) {
      assertNotBefore(body.resolved_date, body.date_reported, 'resolved_date_before_reported');
      const record = await this.prisma.breakdownRecord.create({
         data: {
            equipment_id: equipmentId,
            date_reported: new Date(body.date_reported),
            issue: body.issue,
            action_taken: body.action_taken || null,
            resolved_date: body.resolved_date ? new Date(body.resolved_date) : null,
            status: body.status,
         },
      });

      return {
         ...record,
         date_reported: toDateString(record.date_reported),
         resolved_date: record.resolved_date ? toDateString(record.resolved_date) : null,
      };
   }

   async updateRecord(equipmentId: string, id: string, body: any) {
      assertNotBefore(body.resolved_date, body.date_reported, 'resolved_date_before_reported');
      const record = await this.prisma.breakdownRecord.update({
         where: { breakdown_id: id, equipment_id: equipmentId },
         data: {
            date_reported: body.date_reported ? new Date(body.date_reported) : undefined,
            issue: body.issue,
            action_taken: body.action_taken,
            resolved_date: body.resolved_date ? new Date(body.resolved_date) : null,
            status: body.status,
         },
      });

      return {
         ...record,
         date_reported: toDateString(record.date_reported),
         resolved_date: record.resolved_date ? toDateString(record.resolved_date) : null,
      };
   }

   async deleteRecord(equipmentId: string, id: string) {
      await this.prisma.breakdownRecord.delete({
         where: { breakdown_id: id, equipment_id: equipmentId },
      });
      return { success: true };
   }
}
