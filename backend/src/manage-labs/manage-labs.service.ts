import {
   BadRequestException,
   ForbiddenException,
   Injectable,
   NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ManageLabsService {
   constructor(private prisma: PrismaService) {}

   // Trim user-provided text fields before validation/storage
   // Reusable include object for Prisma queries to fetch faculty, department, and equipment counts
   private labInclude = {
      faculty: true,
      department: true,
      _count: {
         select: {
            equipments: true,
         },
      },
   };

   // Helper to assert a faculty exists; throws NotFoundException when absent
   private async ensureFacultyExists(faculty_id: string) {
      const faculty = await this.prisma.faculty.findUnique({ where: { faculty_id } });

      if (!faculty) {
         throw new NotFoundException({ code: 'faculty_not_found' });
      }

      return faculty;
   }

   // Helper to assert a department exists and optionally belongs to the given faculty
   private async ensureDepartmentExists(department_id: string, faculty_id?: string) {
      const department = await this.prisma.department.findUnique({ where: { department_id } });

      if (!department) {
         throw new NotFoundException({ code: 'department_not_found' });
      }

      if (faculty_id && department.faculty_id && department.faculty_id !== faculty_id) {
         throw new BadRequestException({ code: 'department_not_in_faculty' });
      }

      return department;
   }

   // Map a raw Prisma laboratory object to the API lab summary shape used by the frontend
   private toLabSummary(lab: any) {
      return {
         lab_id: lab.lab_id,
         faculty_id: lab.faculty_id,
         faculty_name: lab.faculty?.faculty_name ?? '',
         department_id: lab.department_id,
         department_name: lab.department?.department_name ?? '',
         lab_name: lab.lab_name,
         location: lab.location,
         equipment_count: lab._count?.equipments ?? 0,
      };
   }

   async getFaculties() {
      return this.prisma.faculty.findMany({
         select: {
            faculty_id: true,
            faculty_name: true,
         },
         orderBy: {
            faculty_name: 'asc',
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
            department_name: 'asc',
         },
      });
   }

   async getLabs(opts?: { page?: number; pageSize?: number; q?: string; faculty_id?: string }) {
      const page = opts?.page && opts.page > 0 ? opts.page : 1;
      const pageSize = opts?.pageSize && opts.pageSize > 0 ? opts.pageSize : 20;

      const where: any = {};
      if (opts?.q) {
         where.OR = [
            { lab_name: { contains: opts.q, mode: 'insensitive' } },
            { location: { contains: opts.q, mode: 'insensitive' } },
            { department: { department_name: { contains: opts.q, mode: 'insensitive' } } },
            { faculty: { faculty_name: { contains: opts.q, mode: 'insensitive' } } },
         ];
      }
      if (opts?.faculty_id && opts.faculty_id !== 'ALL') {
         where.faculty_id = opts.faculty_id;
      }

      const total = await this.prisma.laboratory.count({ where });

      const labs = await this.prisma.laboratory.findMany({
         where,
         include: this.labInclude,
         orderBy: {
            lab_name: 'asc',
         },
         skip: (page - 1) * pageSize,
         take: pageSize,
      });

      return {
         data: labs.map((lab) => this.toLabSummary(lab)),
         total,
         page,
         pageSize,
      };
   }

   async createLab(body: {
      faculty_id: string;
      department_id: string;
      lab_name: string;
      location: string;
   }) {
      // CreateLabDto has already trimmed the text fields and rejected empty ones
      const labName = body.lab_name;
      const location = body.location;

      await this.ensureFacultyExists(body.faculty_id);
      await this.ensureDepartmentExists(body.department_id, body.faculty_id);

      const lab = await this.prisma.laboratory.create({
         data: {
            faculty_id: body.faculty_id,
            department_id: body.department_id,
            lab_name: labName,
            location,
         },
         include: this.labInclude,
      });

      return {
         code: 'lab_created',
         lab: this.toLabSummary(lab),
      };
   }

   async updateLab(
      labId: string,
      body: {
         faculty_id?: string;
         department_id?: string;
         lab_name?: string;
         location?: string;
      }
   ) {
      const existingLab = await this.prisma.laboratory.findUnique({ where: { lab_id: labId } });

      if (!existingLab) {
         throw new NotFoundException({ code: 'no_labs_found' });
      }

      const data: {
         faculty_id?: string;
         department_id?: string;
         lab_name?: string;
         location?: string;
      } = {};

      const targetFacultyId = body.faculty_id ?? existingLab.faculty_id;

      if (body.faculty_id !== undefined) {
         await this.ensureFacultyExists(body.faculty_id);

         data.faculty_id = body.faculty_id;
      }

      if (body.department_id !== undefined) {
         await this.ensureDepartmentExists(body.department_id, targetFacultyId);

         data.department_id = body.department_id;
      } else if (body.faculty_id !== undefined && body.faculty_id !== existingLab.faculty_id) {
         await this.ensureDepartmentExists(existingLab.department_id, body.faculty_id);
      }

      if (body.lab_name !== undefined) {
         data.lab_name = body.lab_name;
      }

      if (body.location !== undefined) {
         data.location = body.location;
      }

      if (Object.keys(data).length === 0) {
         throw new BadRequestException({ code: 'no_fields_to_update' });
      }

      const updatedLab = await this.prisma.laboratory.update({
         where: { lab_id: labId },
         data,
         include: this.labInclude,
      });

      return {
         code: 'lab_updated',
         lab: this.toLabSummary(updatedLab),
      };
   }

   async deleteLab(labId: string) {
      const lab = await this.prisma.laboratory.findUnique({
         where: { lab_id: labId },
         include: {
            _count: {
               select: {
                  equipments: true,
               },
            },
         },
      });

      if (!lab) {
         throw new NotFoundException({ code: 'no_labs_found' });
      }

      if (lab._count.equipments > 0) {
         throw new BadRequestException({ code: 'lab_has_equipment' });
      }

      await this.prisma.$transaction([
         this.prisma.labAdmin.deleteMany({
            where: { lab_id: labId },
         }),
         this.prisma.laboratory.delete({
            where: { lab_id: labId },
         }),
      ]);

      return {
         code: 'lab_deleted',
      };
   }

   // LabAdmin management
   async assignLabAdmin(labId: string, userId: string) {
      const lab = await this.prisma.laboratory.findUnique({ where: { lab_id: labId } });
      if (!lab) {
         throw new NotFoundException({ code: 'no_labs_found' });
      }

      const iu = await this.prisma.internalUser.findUnique({ where: { user_id: userId } });
      if (!iu) {
         throw new NotFoundException({ code: 'user_not_found' });
      }

      try {
         return await this.prisma.labAdmin.create({ data: { lab_id: labId, user_id: userId } });
      } catch (err: any) {
         if (err?.code === 'P2002') {
            throw new BadRequestException({ code: 'already_assigned' });
         }
         throw err;
      }
   }

   // Taking an admin off a lab also takes them off as PIC of that lab's equipment,
   // so they stop getting its booking and result emails
   async unassignLabAdmin(labId: string, userId: string) {
      const [, removed] = await this.prisma.$transaction([
         this.prisma.equipmentPic.deleteMany({
            where: { user_id: userId, equipment: { lab_id: labId } },
         }),
         this.prisma.labAdmin.delete({
            where: { lab_id_user_id: { lab_id: labId, user_id: userId } },
         }),
      ]);
      return removed;
   }

   async listLabAdmins(labId: string) {
      return this.prisma.labAdmin.findMany({
         where: { lab_id: labId },
         include: { user: { include: { user: true } } },
      });
   }

   // user comes from the JWT, which always carries user_id and role
   async listLabAdminsForUser(user: { user_id: string; role: string }, labId: string) {
      if (user.role !== 'SUPER_ADMIN') {
         const allowed = await this.isUserLabAdmin(user.user_id, labId);
         if (!allowed) {
            throw new ForbiddenException({ code: 'forbidden' });
         }
      }

      return this.listLabAdmins(labId);
   }

   async isUserLabAdmin(userId: string, labId: string) {
      const row = await this.prisma.labAdmin.findUnique({
         where: { lab_id_user_id: { lab_id: labId, user_id: userId } },
      });
      return !!row;
   }

   // Return a list of labs visible to a given user.
   // - LAB_ADMIN: only labs where the user is assigned as lab admin
   // - PTJ_ADMIN: only labs belonging to this PTJ admin's faculty
   // - others (SUPER_ADMIN, students, staff, external users): all labs
   async getLabsForUser(user: { user_id: string; role: string }) {
      if (user.role === 'LAB_ADMIN') {
         // find labs where this user is assigned as lab admin
         const rows = await this.prisma.laboratory.findMany({
            where: {
               lab_admins: {
                  some: {
                     user_id: user.user_id,
                  },
               },
            },
            include: {
               ...this.labInclude,
               lab_admins: {
                  include: {
                     user: {
                        include: {
                           user: true,
                        },
                     },
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });

         return rows.map((lab) => ({
            ...this.toLabSummary(lab),
            admins: lab.lab_admins.map((admin) => ({
               user_id: admin.user_id,
               full_name: admin.user.user.full_name,
               email: admin.user.user.email,
            })),
         }));
      }

      if (user.role === 'PTJ_ADMIN') {
         const internalUser = await this.prisma.internalUser.findUnique({
            where: { user_id: user.user_id },
            select: { faculty_id: true },
         });

         if (!internalUser?.faculty_id) {
            return [];
         }

         const rows = await this.prisma.laboratory.findMany({
            where: {
               faculty_id: internalUser.faculty_id,
            },
            include: {
               ...this.labInclude,
               lab_admins: {
                  include: {
                     user: {
                        include: {
                           user: true,
                        },
                     },
                  },
               },
            },
            orderBy: { lab_name: 'asc' },
         });

         return rows.map((lab) => ({
            ...this.toLabSummary(lab),
            admins: lab.lab_admins.map((admin) => ({
               user_id: admin.user_id,
               full_name: admin.user.user.full_name,
               email: admin.user.user.email,
            })),
         }));
      }

      const labs = await this.prisma.laboratory.findMany({
         include: {
            ...this.labInclude,
            lab_admins: {
               include: {
                  user: {
                     include: {
                        user: true,
                     },
                  },
               },
            },
         },
         orderBy: { lab_name: 'asc' },
      });

      return labs.map((lab) => ({
         ...this.toLabSummary(lab),
         admins: lab.lab_admins.map((admin) => ({
            user_id: admin.user_id,
            full_name: admin.user.user.full_name,
            email: admin.user.user.email,
         })),
      }));
   }

   // Users with the LAB_ADMIN role, optionally without the ones already assigned to labId
   async searchAdminCandidates(q?: string, take = 20, skip = 0, labId?: string) {
      const trimmedQuery = q?.trim();
      const where: Prisma.UserWhereInput = {
         role: { role_name: 'LAB_ADMIN' },
         internal_user: {
            is: labId ? { lab_admins: { none: { lab_id: labId } } } : {},
         },
      };

      if (trimmedQuery) {
         where.OR = [
            { full_name: { contains: trimmedQuery, mode: 'insensitive' } },
            { email: { contains: trimmedQuery, mode: 'insensitive' } },
            {
               internal_user: {
                  is: { matric_or_staff_id: { contains: trimmedQuery, mode: 'insensitive' } },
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
         take: Math.min(take, 50),
         skip,
         orderBy: { full_name: 'asc' },
      });
   }
}
