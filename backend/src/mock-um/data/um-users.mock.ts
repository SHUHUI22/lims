import { getAdminSeedConfig } from '../../auth/admin-sso.config';

export type UmPositionCode =
   | 'DEAN'
   | 'DEPUTY_DEAN_UG'
   | 'DEPUTY_DEAN_PG'
   | 'DEPUTY_DEAN_RESEARCH'
   | 'HOD'
   | 'DIRECTOR'
   | 'EXECUTIVE_DIRECTOR'
   | 'STAFF';

export type UmUserCategory =
   | 'UG_STUDENT'
   | 'PG_COURSEWORK_STUDENT'
   | 'PG_RESEARCH_STUDENT'
   | 'STAFF';

/** A person as the UM directory would return them. */
export interface MockUmUser {
   matric_or_staff_id: string;
   full_name: string;
   email: string;
   user_category: UmUserCategory;
   faculty_name: string;
   department_name?: string;
   position?: string;
   position_code?: UmPositionCode;
   is_active: boolean;
}

export type MockUmStaff = MockUmUser & {
   position_code?: UmPositionCode;
   position?: string;
};

export type PersonaCategory = 'APPLICANT' | 'APPROVER' | 'ADMIN';

/**
 * A mock UM user plus what the "Switch User" list needs to show them to testers.
 * The persona fields never leave this module as UM data: MOCK_UM_USER_LIST strips them.
 */
export interface MockUmPersona extends MockUmUser {
   /** Stable id used by the persona login. */
   persona_id: string;
   category: PersonaCategory;
   /** The test group the persona belongs to, shown as a heading in the switcher. */
   test_group: string;
   /** What the persona is for in testing, shown in the switcher. */
   test_role: string;
}

// Persona emails are aliases of the project Gmail (plus addressing), so every notification email reaches one inbox.
const baseEmail = process.env.MOCK_USER_EMAIL_BASE || 'fyplims123';
const alias = (name: string) => `${baseEmail}+${name}@gmail.com`;
const adminConfig = getAdminSeedConfig();

const SCIENCE = 'Faculty of Science';
const PHYSICS = 'Department Of Physics';
const PHARMACY = 'Faculty of Pharmacy';
const PHARM_CHEM = 'Department Of Pharmaceutical Chemistry';
const RESEARCH_OFFICE = 'Deputy Vice-Chancellor (Research and Innovation)';
const RESEARCH_DEVELOPMENT = 'Department of Research Development';

const GROUP_SCIENCE = 'Science – Physics';
const GROUP_PHARMACY = 'Pharmacy – Pharmaceutical Chemistry';
const GROUP_ADMIN = 'System Administrators';

/**
 * The test users: just enough people to walk every approval workflow once.
 *
 * Approval workflows (3 stages each):
 *   UG student  → Supervisor → HOD / Deputy Dean (UG) → RFAC (Super Admin)
 *   PG student  → Supervisor → HOD / Deputy Dean (PG) → RFAC (Super Admin)
 *   Staff       → HOD        → Dean                   → RFAC (Super Admin)
 * Stage 2 for students escalates to the Deputy Dean when the supervisor is also the HOD.
 *
 * Groups:
 *   Science – Physics     the full chain for all three workflows
 *   Pharmacy – Pharm Chem a second faculty, to check one faculty's approvers cannot see another's applications
 *   System Administrators the Super Admin (RFAC) and two Lab Admins, one per lab
 *
 * Each Lab Admin must manage a lab in their own profile faculty, or the STAR rule that an auditor
 * comes from outside the lab's faculty stops working: Lab Admin 1 (DVC Research) runs a lab created
 * under DVC Research, Lab Admin 2 (Science – Physics) runs a Science lab, so each can audit the other.
 *
 * Staff IDs: S1xxxx Science, S2xxxx Pharmacy. Admin IDs match prisma/seed.ts.
 */
export const MOCK_UM_PERSONAS: MockUmPersona[] = [
   // ========================================================
   // 1. SCIENCE – PHYSICS (full chain for every workflow)
   // ========================================================
   {
      persona_id: 'sci-ug-student',
      category: 'APPLICANT',
      test_group: GROUP_SCIENCE,
      test_role: 'UG student',
      matric_or_staff_id: '22010001',
      full_name: 'Aiman Hakimi bin Rosli',
      email: alias('ug.sci.phys'),
      user_category: 'UG_STUDENT',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      is_active: true,
   },
   {
      persona_id: 'sci-pg-coursework',
      category: 'APPLICANT',
      test_group: GROUP_SCIENCE,
      test_role: 'PG coursework student',
      matric_or_staff_id: '23020001',
      full_name: 'Nurul Izzah binti Kamal',
      email: alias('pgc.sci.phys'),
      user_category: 'PG_COURSEWORK_STUDENT',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      is_active: true,
   },
   {
      persona_id: 'sci-pg-research',
      category: 'APPLICANT',
      test_group: GROUP_SCIENCE,
      test_role: 'PG research student',
      matric_or_staff_id: '23030001',
      full_name: 'Tan Wei Ling',
      email: alias('pgr.sci.phys'),
      user_category: 'PG_RESEARCH_STUDENT',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      is_active: true,
   },
   {
      persona_id: 'sci-staff',
      category: 'APPLICANT',
      test_group: GROUP_SCIENCE,
      test_role: 'Staff applicant',
      matric_or_staff_id: 'S10001',
      full_name: 'Dr. Rajesh Kumar a/l Muthu',
      email: alias('staff.sci.phys'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      position_code: 'STAFF',
      position: 'Senior Lecturer',
      is_active: true,
   },
   {
      persona_id: 'sci-supervisor',
      category: 'APPROVER',
      test_group: GROUP_SCIENCE,
      test_role: 'Supervisor · stage 1 for students',
      matric_or_staff_id: 'S10002',
      full_name: 'Prof. Dr. Lim Kok Seng',
      email: alias('sv.sci.phys'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      position_code: 'STAFF',
      position: 'Professor',
      is_active: true,
   },
   {
      persona_id: 'sci-hod',
      category: 'APPROVER',
      test_group: GROUP_SCIENCE,
      test_role: 'HOD · stage 2 for students, stage 1 for staff',
      matric_or_staff_id: 'S10003',
      full_name: 'Prof. Dr. Siti Aminah binti Yusof',
      email: alias('hod.physics'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   {
      persona_id: 'sci-deputy-dean-ug',
      category: 'APPROVER',
      test_group: GROUP_SCIENCE,
      test_role: 'Deputy Dean (UG) · stage 2 for UG students',
      matric_or_staff_id: 'S10004',
      full_name: 'Prof. Dr. Mohd Hafiz bin Abdullah',
      email: alias('deputydean.ug.sci'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      position_code: 'DEPUTY_DEAN_UG',
      position: 'Deputy Dean (Undergraduate)',
      is_active: true,
   },
   {
      persona_id: 'sci-deputy-dean-pg',
      category: 'APPROVER',
      test_group: GROUP_SCIENCE,
      test_role: 'Deputy Dean (PG) · stage 2 for PG students',
      matric_or_staff_id: 'S10005',
      full_name: 'Prof. Dr. Wong Mei Yee',
      email: alias('deputydean.pg.sci'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      position_code: 'DEPUTY_DEAN_PG',
      position: 'Deputy Dean (Postgraduate)',
      is_active: true,
   },
   {
      persona_id: 'sci-dean',
      category: 'APPROVER',
      test_group: GROUP_SCIENCE,
      test_role: 'Dean · stage 2 for staff',
      matric_or_staff_id: 'S10006',
      full_name: 'Prof. Dr. Ahmad Zaki bin Hassan',
      email: alias('dean.sci'),
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      position_code: 'DEAN',
      position: 'Dean',
      is_active: true,
   },

   // ========================================================
   // 2. PHARMACY – PHARMACEUTICAL CHEMISTRY (second faculty)
   // ========================================================
   {
      persona_id: 'pha-ug-student',
      category: 'APPLICANT',
      test_group: GROUP_PHARMACY,
      test_role: 'UG student',
      matric_or_staff_id: '22010002',
      full_name: 'Chong Jia Hui',
      email: alias('ug.pha.chem'),
      user_category: 'UG_STUDENT',
      faculty_name: PHARMACY,
      department_name: PHARM_CHEM,
      is_active: true,
   },
   {
      persona_id: 'pha-supervisor',
      category: 'APPROVER',
      test_group: GROUP_PHARMACY,
      test_role: 'Supervisor · stage 1 for students',
      matric_or_staff_id: 'S20001',
      full_name: 'Dr. Nor Azlina binti Ibrahim',
      email: alias('sv.pha.chem'),
      user_category: 'STAFF',
      faculty_name: PHARMACY,
      department_name: PHARM_CHEM,
      position_code: 'STAFF',
      position: 'Senior Lecturer',
      is_active: true,
   },
   {
      persona_id: 'pha-hod',
      category: 'APPROVER',
      test_group: GROUP_PHARMACY,
      test_role: 'HOD · stage 2 for students',
      matric_or_staff_id: 'S20002',
      full_name: 'Prof. Dr. Kavitha a/p Subramaniam',
      email: alias('hod.pha.chem'),
      user_category: 'STAFF',
      faculty_name: PHARMACY,
      department_name: PHARM_CHEM,
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },

   // ========================================================
   // 3. SYSTEM ADMINISTRATORS (emails come from ADMIN_*_EMAIL in .env; profiles match prisma/seed.ts)
   // ========================================================
   {
      persona_id: 'super-admin',
      category: 'ADMIN',
      test_group: GROUP_ADMIN,
      test_role: 'Super Admin (RFAC) · stage 3, system setup',
      matric_or_staff_id: 'SUPER001',
      full_name: 'LIMS Super Admin',
      email: adminConfig.superAdminEmail,
      user_category: 'STAFF',
      faculty_name: RESEARCH_OFFICE,
      department_name: RESEARCH_DEVELOPMENT,
      is_active: true,
   },
   {
      persona_id: 'lab-admin',
      category: 'ADMIN',
      test_group: GROUP_ADMIN,
      test_role: 'Lab Admin 1 · manages a central (DVC) lab',
      matric_or_staff_id: 'LAB001',
      full_name: 'LIMS Lab Admin 1',
      email: adminConfig.labAdminEmail,
      user_category: 'STAFF',
      faculty_name: RESEARCH_OFFICE,
      department_name: RESEARCH_DEVELOPMENT,
      is_active: true,
   },
   {
      persona_id: 'lab-admin-2',
      category: 'ADMIN',
      test_group: GROUP_ADMIN,
      test_role: 'Lab Admin 2 · manages a Science lab',
      matric_or_staff_id: 'LAB002',
      full_name: 'LIMS Lab Admin 2',
      email: adminConfig.labAdmin2Email,
      user_category: 'STAFF',
      faculty_name: SCIENCE,
      department_name: PHYSICS,
      is_active: true,
   },
];

/**
 * The developer's own UM student account, so they can test the real Google login as a student.
 * Laptop only: added when DEV_INCLUDE_OWN_ACCOUNT=true, and never in production,
 * so stakeholders on the deployed server never see it.
 */
const DEVELOPER_OWN_ACCOUNT: MockUmPersona = {
   persona_id: 'dev-own-student',
   category: 'APPLICANT',
   test_group: 'Developer (laptop only)',
   test_role: 'Own UM student account · real Google login',
   matric_or_staff_id: '23004975',
   full_name: 'SHU HUI GOH',
   email: '23004975@siswa.um.edu.my',
   user_category: 'UG_STUDENT',
   faculty_name: 'Faculty of Computer Science and Information Technology',
   department_name: 'Department of Software Engineering',
   is_active: true,
};

if (process.env.DEV_INCLUDE_OWN_ACCOUNT?.trim().toLowerCase() === 'true' && process.env.NODE_ENV !== 'production') {
   MOCK_UM_PERSONAS.push(DEVELOPER_OWN_ACCOUNT);
}

/** The mock UM directory: the personas as UM would return them, without the testing fields. */
export const MOCK_UM_USER_LIST: MockUmUser[] = MOCK_UM_PERSONAS.map(
   ({ persona_id: _personaId, category: _category, test_group: _testGroup, test_role: _testRole, ...user }) => user,
);

// Preserves backward compatibility for modules querying staff
export const MOCK_UM_STAFF_LIST: MockUmStaff[] = MOCK_UM_USER_LIST.filter(
   (u) => u.user_category === 'STAFF',
) as MockUmStaff[];
