import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
   MOCK_UM_USER_LIST,
   MockUmStaff,
   MockUmUser,
   UmPositionCode,
} from './data/um-users.mock';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';
import { GetUsersFilterDto } from './dto/get-users-filter.dto';
import { PrismaService } from '../prisma/prisma.service';
import { getAllowedSsoEmails } from '../auth/admin-sso.config';

@Injectable()
export class MockUmService {
   private readonly userList: MockUmUser[] = MOCK_UM_USER_LIST;

   constructor(@Optional() private readonly prisma?: PrismaService) {}


   getAllUsers(filter?: GetUsersFilterDto): MockUmUser[] {
      let result = [...this.userList];

      if (!filter) {
         return result;
      }

      const { user_category, faculty_name, department_name, position_code, search, is_active } = filter;

      if (user_category) {
         result = result.filter((u) => u.user_category === user_category);
      }

      if (faculty_name) {
         result = result.filter(
            (u) => u.faculty_name.toLowerCase() === faculty_name.toLowerCase(),
         );
      }

      if (department_name) {
         result = result.filter(
            (u) => u.department_name?.toLowerCase() === department_name.toLowerCase(),
         );
      }

      if (position_code) {
         result = result.filter(
            (u) => !!u.position_code && u.position_code.toUpperCase() === position_code.toUpperCase(),
         );
      }

      if (is_active !== undefined) {
         result = result.filter((u) => u.is_active === is_active);
      }

      if (search) {
         const q = search.trim().toLowerCase();
         result = result.filter(
            (u) =>
               u.full_name.toLowerCase().includes(q) ||
               u.email.toLowerCase().includes(q) ||
               u.matric_or_staff_id.toLowerCase().includes(q) ||
               (u.position ? u.position.toLowerCase().includes(q) : false) ||
               u.faculty_name.toLowerCase().includes(q) ||
               (u.department_name && u.department_name.toLowerCase().includes(q)),
         );
      }

      return result;
   }

   getUserByEmail(email: string): MockUmUser | null {
      if (!email) return null;
      const normalized = email.trim().toLowerCase();
      const users = this.getAllUsers();
      return users.find((u) => u.email.toLowerCase() === normalized) || null;
   }

   getUserByMatricOrStaffId(id: string): MockUmUser | null {
      if (!id) return null;
      const normalized = id.trim().toUpperCase();
      const users = this.getAllUsers();
      return users.find((u) => u.matric_or_staff_id.toUpperCase() === normalized) || null;
   }

   async getStaffList(filter?: GetStaffFilterDto): Promise<MockUmStaff[]> {
      let result = this.userList.filter((u) => u.user_category === 'STAFF') as MockUmStaff[];

      // Always exclude configured test admin SSO emails (fallback even when DB is clean/empty)
      const allowedSsoEmails = getAllowedSsoEmails();
      result = result.filter((s) => !allowedSsoEmails.has(s.email.toLowerCase()));

      // Approach 3 (LIMS DB Role): Dynamically exclude users registered with administrative roles in LIMS DB
      if (this.prisma) {
         try {
            const adminUsers = await this.prisma.user.findMany({
               where: {
                  role: {
                     role_name: {
                        in: ['SUPER_ADMIN', 'LAB_ADMIN'],
                     },
                  },
               },
               select: { email: true },
            });
            if (adminUsers.length > 0) {
               const adminEmails = new Set(adminUsers.map((u) => u.email.toLowerCase()));
               result = result.filter((s) => !adminEmails.has(s.email.toLowerCase()));
            }
         } catch {
            // Gracefully ignore if database is temporarily unavailable in isolated test environments
         }
      }

      if (!filter) {
         return result;
      }

      const { faculty_name, department_name, position_code, search } = filter;

      if (faculty_name) {
         result = result.filter(
            (s) => s.faculty_name.toLowerCase() === faculty_name.toLowerCase(),
         );
      }

      if (department_name) {
         result = result.filter(
            (s) => s.department_name?.toLowerCase() === department_name.toLowerCase(),
         );
      }

      if (position_code) {
         result = result.filter(
            (s) => !!s.position_code && s.position_code.toUpperCase() === position_code.toUpperCase(),
         );
      }

      if (search) {
         const q = search.trim().toLowerCase();
         result = result.filter(
            (s) =>
               s.full_name.toLowerCase().includes(q) ||
               s.email.toLowerCase().includes(q) ||
               (s.position ? s.position.toLowerCase().includes(q) : false) ||
               s.faculty_name.toLowerCase().includes(q) ||
               (s.department_name && s.department_name.toLowerCase().includes(q)),
         );
      }

      return result;
   }

   async getStaffByEmail(email: string): Promise<MockUmStaff> {
      const allStaff = await this.getStaffList();
      const staff = allStaff.find(
         (s) => s.email.toLowerCase() === email.trim().toLowerCase(),
      );
      if (!staff) {
         throw new NotFoundException(`UM Staff with email '${email}' not found`);
      }
      return staff;
   }


   getPositions(): { code: UmPositionCode; title: string }[] {
      const positionMap: Partial<Record<UmPositionCode, string>> = {
         DEAN: 'Dean',
         DEPUTY_DEAN_UG: 'Deputy Dean (Undergraduate)',
         DEPUTY_DEAN_PG: 'Deputy Dean (Postgraduate)',
         DEPUTY_DEAN_RESEARCH: 'Deputy Dean (Research & Development)',
         HOD: 'Head of Department',
         DIRECTOR: 'Director',
         EXECUTIVE_DIRECTOR: 'Executive Director',
      };

      return (Object.keys(positionMap) as UmPositionCode[]).map((code) => ({
         code,
         title: positionMap[code]!,
      }));
   }
}
