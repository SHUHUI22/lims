import { Injectable, Optional } from '@nestjs/common';
import {
   MOCK_UM_USER_LIST,
   MockUmUser,
   UmPositionCode,
} from './data/um-users.mock';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';
import { PrismaService } from '../prisma/prisma.service';
import { getAdminEmails } from '../auth/admin-emails.config';

@Injectable()
export class MockUmService {
   private readonly userList: MockUmUser[] = MOCK_UM_USER_LIST;

   constructor(@Optional() private readonly prisma?: PrismaService) {}

   // Lookups are async like a call to UM's real directory API would be, so replacing this mock
   // with the real directory later does not change any caller.

   /** One person by email (any capitals), or null when UM does not know them. */
   async getUserByEmail(email: string): Promise<MockUmUser | null> {
      if (!email) return null;
      const normalized = email.trim().toLowerCase();
      return this.userList.find((u) => u.email.toLowerCase() === normalized) || null;
   }

   async getStaffList(filter?: GetStaffFilterDto): Promise<MockUmUser[]> {
      let result = this.userList.filter((u) => u.user_category === 'STAFF');

      // Always exclude configured test admin SSO emails (fallback even when DB is clean/empty)
      const allowedSsoEmails = getAdminEmails();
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
