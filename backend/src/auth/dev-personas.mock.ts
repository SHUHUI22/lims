import { MOCK_UM_USER_LIST, UmPositionCode } from '../mock-um/data/um-users.mock';

export interface DevPersona {
   persona_id: string;
   category: 'APPLICANT' | 'APPROVER' | 'ADMIN';
   full_name: string;
   email: string;
   role:
      | 'UG_STUDENT'
      | 'PG_COURSEWORK_STUDENT'
      | 'PG_RESEARCH_STUDENT'
      | 'STAFF'
      | 'LAB_ADMIN'
      | 'PTJ_ADMIN'
      | 'SUPER_ADMIN';
   faculty_name?: string;
   department_name?: string;
   matric_or_staff_id: string;
   position_code?: UmPositionCode;
   position?: string | null;
}

const getMockUser = (identifier: string) => {
   const normalized = identifier.toLowerCase();
   const user = MOCK_UM_USER_LIST.find(
      (u) =>
         u.matric_or_staff_id.toLowerCase() === normalized ||
         u.email.toLowerCase() === normalized,
   );
   if (!user) {
      throw new Error(`User with identifier "${identifier}" not found in MOCK_UM_USER_LIST`);
   }
   return user;
};

const makePersona = (
   persona_id: string,
   category: 'APPLICANT' | 'APPROVER' | 'ADMIN',
   identifier: string,
   overrideRole?: DevPersona['role'],
): DevPersona => {
   const u = getMockUser(identifier);
   return {
      persona_id,
      category,
      full_name: u.full_name,
      email: u.email,
      role: overrideRole || (u.user_category as DevPersona['role']),
      matric_or_staff_id: u.matric_or_staff_id,
      faculty_name: u.faculty_name,
      department_name: u.department_name,
      position_code: u.position_code,
      position: u.position,
   };
};

export const getDevPersonas = (): DevPersona[] => {
   return [
      // ==========================================
      // 1. APPLICANTS (Students & Staff)
      // ==========================================
      makePersona('ug-shuhui', 'APPLICANT', '23004975'),
      makePersona('ug-sci-phys', 'APPLICANT', '22001111'),
      makePersona('ug-pha-chem', 'APPLICANT', '22002222'),
      makePersona('pgc-eng-mech', 'APPLICANT', '23003333'),
      makePersona('pgr-med-anat', 'APPLICANT', '23004444'),
      makePersona('staff-sci-chem', 'APPLICANT', 'STAFF099'),

      // ==========================================
      // 2. APPROVERS (Supervisors, HODs, Deans, Deputy Deans)
      // ==========================================
      makePersona('sv-sci-phys', 'APPROVER', 'SV_SCI_01'),
      makePersona('sv-pha-chem', 'APPROVER', 'SV_PHA_01'),
      makePersona('sv-eng-mech', 'APPROVER', 'SV_ENG_01'),
      makePersona('sv-med-anat', 'APPROVER', 'SV_MED_01'),
      makePersona('hod-sci-phys', 'APPROVER', 'HOD_SCI_PHYS', 'PTJ_ADMIN'),
      makePersona('deputydean-ug-sci', 'APPROVER', 'DDUG_SCI', 'PTJ_ADMIN'),
      makePersona('hod-pha-chem', 'APPROVER', 'HOD_PHA_CHEM', 'PTJ_ADMIN'),
      makePersona('deputydean-ug-pha', 'APPROVER', 'DDUG_PHA', 'PTJ_ADMIN'),
      makePersona('hod-eng-mech', 'APPROVER', 'HOD_ENG_MECH', 'PTJ_ADMIN'),
      makePersona('deputydean-pg-eng', 'APPROVER', 'DDPG_ENG', 'PTJ_ADMIN'),
      makePersona('hod-med-anat', 'APPROVER', 'HOD_MED_ANAT', 'PTJ_ADMIN'),
      makePersona('deputydean-pg-med', 'APPROVER', 'DDPG_MED', 'PTJ_ADMIN'),
      makePersona('hod-sci-chem', 'APPROVER', 'HOD_SCI_CHEM', 'PTJ_ADMIN'),
      makePersona('dean-sci', 'APPROVER', 'DEAN_SCI', 'PTJ_ADMIN'),

      // ==========================================
      // 3. ADMINS (Stage 3 Approver & System Admins)
      // ==========================================
      makePersona('super-admin', 'ADMIN', 'SUPER001', 'SUPER_ADMIN'),
      makePersona('lab-admin-2', 'ADMIN', 'LAB002', 'LAB_ADMIN'),
      makePersona('lab-admin', 'ADMIN', 'LAB001', 'LAB_ADMIN'),
   ];
};

