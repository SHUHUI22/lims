import { Injectable, NotFoundException } from '@nestjs/common';
import {
   MOCK_UM_STAFF_LIST,
   MockUmStaff,
   UmPositionCode,
} from './data/um-staff-list.mock';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';
import { getDevPersonas } from '../auth/dev-personas.mock';

@Injectable()
export class MockUmService {
   private readonly staffList: MockUmStaff[] = MOCK_UM_STAFF_LIST;

   getStaffList(filter?: GetStaffFilterDto): MockUmStaff[] {
      const devPersonas = getDevPersonas();
      const devStaffList: MockUmStaff[] = devPersonas
         .filter((p) => p.role === 'STAFF')
         .map((p) => ({
            full_name: p.full_name,
            email: p.email,
            faculty_name: p.faculty_name || 'Faculty of Science',
            department_name: p.department_name,
            position_code: (p.position_code || 'STAFF') as UmPositionCode,
            position: p.position || 'Staff',
         }));

      const map = new Map<string, MockUmStaff>();
      for (const s of [...devStaffList, ...this.staffList]) {
         map.set(s.email.toLowerCase(), s);
      }
      let result = Array.from(map.values());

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
            (s) => s.position_code.toUpperCase() === position_code.toUpperCase(),
         );
      }

      if (search) {
         const q = search.trim().toLowerCase();
         result = result.filter(
            (s) =>
               s.full_name.toLowerCase().includes(q) ||
               s.email.toLowerCase().includes(q) ||
               s.position.toLowerCase().includes(q) ||
               s.faculty_name.toLowerCase().includes(q) ||
               (s.department_name && s.department_name.toLowerCase().includes(q)),
         );
      }

      return result;
   }

   getStaffByEmail(email: string): MockUmStaff {
      const allStaff = this.getStaffList();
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
