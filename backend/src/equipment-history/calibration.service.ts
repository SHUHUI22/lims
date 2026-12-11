import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertNotBefore, toDateString } from './date.utils';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class CalibrationService {
   constructor(
      private prisma: PrismaService,
      private storageService: StorageService,
   ) {}

   private getCalibrationStatus(nextCalibrationDate: Date | string): 'VALID' | 'EXPIRED' {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const nextCal = new Date(nextCalibrationDate);
      nextCal.setHours(0, 0, 0, 0);
      return nextCal.getTime() >= today.getTime() ? 'VALID' : 'EXPIRED';
   }

   async getHistory(equipmentId: string) {
      const history = await this.prisma.calibrationRecord.findMany({
         where: { equipment_id: equipmentId },
         orderBy: { date: 'desc' },
      });

      return history.map((item) => ({
         ...item,
         status: this.getCalibrationStatus(item.next_calibration),
         date: toDateString(item.date),
         next_calibration: toDateString(item.next_calibration),
      }));
   }

    async createRecord(equipmentId: string, body: any, file?: any) {
      assertNotBefore(body.next_calibration, body.date, 'next_calibration_before_date');
      const status = this.getCalibrationStatus(body.next_calibration);
      const fileUrl = file
         ? `/uploads/equipment/certificates/${file.filename}`
         : (body.file_url || null);

      const record = await this.prisma.calibrationRecord.create({
         data: {
            equipment_id: equipmentId,
            date: new Date(body.date),
            calibrated_by: body.calibrated_by,
            certificate_no: body.certificate_no,
            next_calibration: new Date(body.next_calibration),
            status: status,
            file_url: fileUrl,
         },
      });

      return {
         ...record,
         date: toDateString(record.date),
         next_calibration: toDateString(record.next_calibration),
      };
   }

   async updateRecord(equipmentId: string, id: string, body: any, file?: any) {
      assertNotBefore(body.next_calibration, body.date, 'next_calibration_before_date');
      const status = body.next_calibration
         ? this.getCalibrationStatus(body.next_calibration)
         : undefined;

      let fileUrl: string | null | undefined = undefined;
      if (file) {
         fileUrl = `/uploads/equipment/certificates/${file.filename}`;

         const oldRecord = await this.prisma.calibrationRecord.findUnique({
            where: { calibration_id: id, equipment_id: equipmentId },
            select: { file_url: true },
         });
         if (oldRecord?.file_url) {
            this.storageService.deleteFile(oldRecord.file_url);
         }
      } else if (body.file_url !== undefined) {
         fileUrl = body.file_url || null;
      }

      const record = await this.prisma.calibrationRecord.update({
         where: { calibration_id: id, equipment_id: equipmentId },
         data: {
            date: body.date ? new Date(body.date) : undefined,
            calibrated_by: body.calibrated_by,
            certificate_no: body.certificate_no,
            next_calibration: body.next_calibration ? new Date(body.next_calibration) : undefined,
            status: status,
            file_url: fileUrl,
         },
      });

      return {
         ...record,
         date: toDateString(record.date),
         next_calibration: toDateString(record.next_calibration),
      };
   }

   async deleteRecord(equipmentId: string, id: string) {
      const oldRecord = await this.prisma.calibrationRecord.findUnique({
         where: { calibration_id: id, equipment_id: equipmentId },
         select: { file_url: true },
      });
      if (oldRecord?.file_url) {
         this.storageService.deleteFile(oldRecord.file_url);
      }

      await this.prisma.calibrationRecord.delete({
         where: { calibration_id: id, equipment_id: equipmentId },
      });
      return { success: true };
   }
}
