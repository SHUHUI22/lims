import { Injectable, NotFoundException } from '@nestjs/common';
import {
   MOCK_UM_STAFF_LIST,
   MockUmStaff,
   UmPositionCode,
} from './data/um-staff-list.mock';
import { GetStaffFilterDto } from './dto/get-staff-filter.dto';

@Injectable()
export class MockUmService {
   private readonly staffList: MockUmStaff[] = MOCK_UM_STAFF_LIST;

   getStaffList(filter?: GetStaffFilterDto): MockUmStaff[] {
      let result = [...this.staffList];

      if (!filter) {
         return result;
      }

      const { ptj_code, jab_code, position_code, search } = filter;

      if (ptj_code) {
         result = result.filter(
            (s) => s.ptj_code.toUpperCase() === ptj_code.toUpperCase(),
         );
      }

      if (jab_code) {
         result = result.filter(
            (s) => s.jab_code?.toUpperCase() === jab_code.toUpperCase(),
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
               s.position_title.toLowerCase().includes(q) ||
               s.faculty_name.toLowerCase().includes(q) ||
               (s.department_name && s.department_name.toLowerCase().includes(q)),
         );
      }

      return result;
   }

   getStaffByEmail(email: string): MockUmStaff {
      const staff = this.staffList.find(
         (s) => s.email.toLowerCase() === email.trim().toLowerCase(),
      );
      if (!staff) {
         throw new NotFoundException(`UM Staff with email '${email}' not found`);
      }
      return staff;
   }

   getPositions(): { code: UmPositionCode; title: string }[] {
      const positionMap: Record<UmPositionCode, string> = {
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
         title: positionMap[code],
      }));
   }
}
