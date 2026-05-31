import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsageLogsService {
   constructor(private prisma: PrismaService) {}

   async getLogs(equipmentId: string) {
      const logs = await this.prisma.equipmentUsageLog.findMany({
         where: { equipment_id: equipmentId },
         orderBy: { date: 'desc' },
      });

      return logs;
   }
}
