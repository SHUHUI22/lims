import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FacultyService {
   constructor(private readonly prisma: PrismaService) {}

   async getFaculties(includeDepartments = false) {
      return this.prisma.faculty.findMany({
         select: {
            faculty_id: true,
            faculty_name: true,
            ...(includeDepartments
               ? {
                    departments: {
                       select: {
                          department_id: true,
                          department_name: true,
                          faculty_id: true,
                       },
                       orderBy: {
                          department_name: 'asc' as const,
                       },
                    },
                 }
               : {}),
         },
         orderBy: {
            faculty_name: 'asc' as const,
         },
      });
   }

   async getDepartments(facultyId?: string) {
      return this.prisma.department.findMany({
         where: facultyId ? { faculty_id: facultyId } : undefined,
         select: {
            department_id: true,
            department_name: true,
            faculty_id: true,
         },
         orderBy: {
            department_name: 'asc' as const,
         },
      });
   }
}
