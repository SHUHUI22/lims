import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toDateString } from './date.utils';

@Injectable()
export class MaintenanceService {
   constructor(private prisma: PrismaService) {}

   async getHistory(equipmentId: string) {
      const history = await this.prisma.maintenanceRecord.findMany({
         where: { equipment_id: equipmentId },
         orderBy: { date: 'desc' },
      });

      return history.map((item) => ({
         ...item,
         date: toDateString(item.date),
      }));
   }

   async createRecord(equipmentId: string, body: any) {
      const record = await this.prisma.maintenanceRecord.create({
         data: {
            equipment_id: equipmentId,
            date: new Date(body.date),
            type: body.type,
            performed_by: body.performed_by,
            description: body.description,
            status: body.status,
         },
      });

      return {
         ...record,
         date: toDateString(record.date),
      };
   }

   async updateRecord(equipmentId: string, id: string, body: any) {
      const record = await this.prisma.maintenanceRecord.update({
         where: { maintenance_id: id, equipment_id: equipmentId },
         data: {
            date: body.date ? new Date(body.date) : undefined,
            type: body.type,
            performed_by: body.performed_by,
            description: body.description,
            status: body.status,
         },
      });

      return {
         ...record,
         date: toDateString(record.date),
      };
   }

   async deleteRecord(equipmentId: string, id: string) {
      await this.prisma.maintenanceRecord.delete({
         where: { maintenance_id: id, equipment_id: equipmentId },
      });
      return { success: true };
   }
}
