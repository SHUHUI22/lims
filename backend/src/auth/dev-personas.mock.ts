import { getAdminSeedConfig } from './admin-sso.config';
import { MOCK_UM_STAFF_LIST, UmPositionCode } from '../mock-um/data/um-staff-list.mock';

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

const baseEmail = process.env.DEV_NOTIFICATION_BASE_EMAIL || 'gohshuhui22';

const getStaff = (suffix: string) => {
   const staff = MOCK_UM_STAFF_LIST.find((s) => s.email.includes(suffix));
   if (!staff) {
      throw new Error(`Staff with email suffix "${suffix}" not found in MOCK_UM_STAFF_LIST`);
   }
   return staff;
};

const makeStaffPersona = (
   persona_id: string,
   category: 'APPLICANT' | 'APPROVER',
   role: 'STAFF' | 'PTJ_ADMIN',
   matric_or_staff_id: string,
   emailSuffix: string,
): DevPersona => {
   const staff = getStaff(emailSuffix);
   return {
      persona_id,
      category,
      full_name: staff.full_name,
      email: staff.email,
      role,
      matric_or_staff_id,
      faculty_name: staff.faculty_name,
      department_name: staff.department_name,
      position_code: staff.position_code,
      position: staff.position,
   };
};

export const getDevPersonas = (): DevPersona[] => {
   const adminConfig = getAdminSeedConfig();

   return [
      // ==========================================
      // 1. APPLICANTS (Students & Staff)
      // ==========================================
      {
         persona_id: 'ug-sci-phys',
         category: 'APPLICANT',
         full_name: 'Ali (UG Student 1 - Science)',
         email: `${baseEmail}+ug.sci.phys@gmail.com`,
         role: 'UG_STUDENT',
         matric_or_staff_id: '22001111',
         faculty_name: 'Faculty of Science',
         department_name: 'Department Of Physics',
      },
      {
         persona_id: 'ug-pha-chem',
         category: 'APPLICANT',
         full_name: 'Siti (UG Student 2 - Pharmacy)',
         email: `${baseEmail}+ug.pha.chem@gmail.com`,
         role: 'UG_STUDENT',
         matric_or_staff_id: '22002222',
         faculty_name: 'Faculty of Pharmacy',
         department_name: 'Department Of Pharmaceutical Chemistry',
      },
      {
         persona_id: 'pgc-eng-mech',
         category: 'APPLICANT',
         full_name: 'John (PG Coursework - Eng)',
         email: `${baseEmail}+pgc.eng.mech@gmail.com`,
         role: 'PG_COURSEWORK_STUDENT',
         matric_or_staff_id: '23003333',
         faculty_name: 'Faculty of Engineering',
         department_name: 'Department Of Mechanical Engineering',
      },
      {
         persona_id: 'pgr-med-anat',
         category: 'APPLICANT',
         full_name: 'Dr. Sarah (PG Research - Med)',
         email: `${baseEmail}+pgr.med.anat@gmail.com`,
         role: 'PG_RESEARCH_STUDENT',
         matric_or_staff_id: '23004444',
         faculty_name: 'Faculty of Medicine',
         department_name: 'Department Of Anatomy',
      },
      makeStaffPersona('staff-sci-chem', 'APPLICANT', 'STAFF', 'STAFF099', 'staff.sci.chem'),

      // ==========================================
      // 2. APPROVERS (Supervisors, HODs, Deans, Deputy Deans)
      // ==========================================
      makeStaffPersona('sv-sci-phys', 'APPROVER', 'STAFF', 'SV_SCI_01', 'sv.sci.phys'),
      makeStaffPersona('sv-pha-chem', 'APPROVER', 'STAFF', 'SV_PHA_01', 'sv.pha.chem'),
      makeStaffPersona('sv-eng-mech', 'APPROVER', 'STAFF', 'SV_ENG_01', 'sv.eng.mech'),
      makeStaffPersona('sv-med-anat', 'APPROVER', 'STAFF', 'SV_MED_01', 'sv.med.anat'),
      makeStaffPersona('hod-sci-phys', 'APPROVER', 'PTJ_ADMIN', 'HOD_SCI_PHYS', 'hod.physics'),
      makeStaffPersona('deputydean-ug-sci', 'APPROVER', 'PTJ_ADMIN', 'DDUG_SCI', 'deputydean.ug.sci'),
      makeStaffPersona('hod-pha-chem', 'APPROVER', 'PTJ_ADMIN', 'HOD_PHA_CHEM', 'hod.pha.chem'),
      makeStaffPersona('deputydean-ug-pha', 'APPROVER', 'PTJ_ADMIN', 'DDUG_PHA', 'deputydean.ug.pha'),
      makeStaffPersona('hod-eng-mech', 'APPROVER', 'PTJ_ADMIN', 'HOD_ENG_MECH', 'hod.eng.mech'),
      makeStaffPersona('deputydean-pg-eng', 'APPROVER', 'PTJ_ADMIN', 'DDPG_ENG', 'deputydean.pg.eng'),
      makeStaffPersona('hod-med-anat', 'APPROVER', 'PTJ_ADMIN', 'HOD_MED_ANAT', 'hod.med.anat'),
      makeStaffPersona('deputydean-pg-med', 'APPROVER', 'PTJ_ADMIN', 'DDPG_MED', 'deputydean.pg.med'),
      makeStaffPersona('hod-sci-chem', 'APPROVER', 'PTJ_ADMIN', 'HOD_SCI_CHEM', 'hod.chemistry'),
      makeStaffPersona('dean-sci', 'APPROVER', 'PTJ_ADMIN', 'DEAN_SCI', 'dean.sci'),

      // ==========================================
      // 3. ADMINS (Stage 3 Approver & System Admins)
      // ==========================================
      {
         persona_id: 'super-admin',
         category: 'ADMIN',
         full_name: 'LIMS Super Admin (RFAC)',
         email: adminConfig.superAdminEmail,
         role: 'SUPER_ADMIN',
         matric_or_staff_id: 'SUPER001',
         position_code: 'DIRECTOR',
         position: 'Super Administrator',
      },
      {
         persona_id: 'lab-admin-2',
         category: 'ADMIN',
         full_name: 'LIMS Lab Admin 2',
         email: adminConfig.ptjAdminEmail,
         role: 'LAB_ADMIN',
         matric_or_staff_id: 'LAB002',
         position: 'Laboratory Administrator 2',
      },
      {
         persona_id: 'lab-admin',
         category: 'ADMIN',
         full_name: 'LIMS Lab Admin',
         email: adminConfig.labAdminEmail,
         role: 'LAB_ADMIN',
         matric_or_staff_id: 'LAB001',
         position: 'Laboratory Administrator',
      },
   ];
};
