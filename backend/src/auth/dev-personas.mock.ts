import { MOCK_UM_PERSONAS, PersonaCategory, UmPositionCode } from '../mock-um/data/um-users.mock';
import { LimsRoleName, resolveUmRole } from './um-role';

export interface DevPersona {
   persona_id: string;
   category: PersonaCategory;
   test_group: string;
   test_role: string;
   full_name: string;
   email: string;
   role: LimsRoleName;
   faculty_name?: string;
   department_name?: string;
   matric_or_staff_id: string;
   position_code?: UmPositionCode;
   position?: string | null;
}

/**
 * The "Switch User" list, built from the mock UM directory so every directory user can be picked,
 * with the same role Google login would give them.
 */
export const getDevPersonas = (): DevPersona[] =>
   MOCK_UM_PERSONAS.map((p) => ({
      persona_id: p.persona_id,
      category: p.category,
      test_group: p.test_group,
      test_role: p.test_role,
      full_name: p.full_name,
      email: p.email,
      role: resolveUmRole(p.email, p),
      faculty_name: p.faculty_name,
      department_name: p.department_name,
      matric_or_staff_id: p.matric_or_staff_id,
      position_code: p.position_code,
      position: p.position,
   }));
