import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PeopleDirectoryService {
   constructor(private prisma: PrismaService) {}

   async searchInternalUsers(q?: string, take = 20, skip = 0, labId?: string) {
      const trimmedQuery = q?.trim();
      const where: any = {
         internal_user: {
            is: {
               lab_admins: labId
                  ? {
                       none: {
                          lab_id: labId,
                       },
                    }
                  : undefined,
            },
         },
         role: { role_name: 'LAB_ADMIN' },
      };

      if (trimmedQuery) {
         where.OR = [
            { full_name: { contains: trimmedQuery, mode: 'insensitive' } },
            { email: { contains: trimmedQuery, mode: 'insensitive' } },
            {
               internal_user: {
                  is: {
                     matric_or_staff_id: { contains: trimmedQuery, mode: 'insensitive' },
                  },
               },
            },
         ];
      }

      return this.prisma.user.findMany({
         where,
         select: {
            user_id: true,
            full_name: true,
            email: true,
            internal_user: { select: { matric_or_staff_id: true } },
         },
         take: Math.min(take || 20, 50),
         skip: skip || 0,
         orderBy: { full_name: 'asc' },
      });
   }
}
