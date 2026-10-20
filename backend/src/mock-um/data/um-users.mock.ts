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

const baseEmail = process.env.DEV_NOTIFICATION_BASE_EMAIL || 'gohshuhui22';
const adminConfig = getAdminSeedConfig();

export const MOCK_UM_USER_LIST: MockUmUser[] = [
   // ========================================================
   // 1. STUDENTS
   // ========================================================
   {
      matric_or_staff_id: '23004975',
      full_name: 'SHU HUI GOH',
      email: '23004975@siswa.um.edu.my',
      user_category: 'UG_STUDENT',
      faculty_name: 'Faculty of Computer Science and Information Technology',
      department_name: 'Department of Software Engineering',
      is_active: true,
   },
   {
      matric_or_staff_id: '22001111',
      full_name: 'Ali (UG Student 1 - Science)',
      email: `${baseEmail}+ug.sci.phys@gmail.com`,
      user_category: 'UG_STUDENT',
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Physics',
      is_active: true,
   },
   {
      matric_or_staff_id: '22002222',
      full_name: 'Siti (UG Student 2 - Pharmacy)',
      email: `${baseEmail}+ug.pha.chem@gmail.com`,
      user_category: 'UG_STUDENT',
      faculty_name: 'Faculty of Pharmacy',
      department_name: 'Department Of Pharmaceutical Chemistry',
      is_active: true,
   },
   {
      matric_or_staff_id: '23003333',
      full_name: 'John (PG Coursework - Eng)',
      email: `${baseEmail}+pgc.eng.mech@gmail.com`,
      user_category: 'PG_COURSEWORK_STUDENT',
      faculty_name: 'Faculty of Engineering',
      department_name: 'Department Of Mechanical Engineering',
      is_active: true,
   },
   {
      matric_or_staff_id: '23004444',
      full_name: 'Dr. Sarah (PG Research - Med)',
      email: `${baseEmail}+pgr.med.anat@gmail.com`,
      user_category: 'PG_RESEARCH_STUDENT',
      faculty_name: 'Faculty of Medicine',
      department_name: 'Department Of Anatomy',
      is_active: true,
   },

   // ========================================================
   // 2. CENTRAL & LAB ADMINISTRATORS
   // ========================================================
   {
      matric_or_staff_id: 'SUPER001',
      full_name: 'LIMS Super Admin (RFAC)',
      email: adminConfig.superAdminEmail,
      user_category: 'STAFF',
      faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
      department_name: 'Department of Research Development',
      is_active: true,
   },
   {
      matric_or_staff_id: 'LAB001',
      full_name: 'LIMS Lab Admin',
      email: adminConfig.labAdminEmail,
      user_category: 'STAFF',
      faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
      department_name: 'Department of Research Development',
      is_active: true,
   },
   {
      matric_or_staff_id: 'LAB002',
      full_name: 'LIMS Lab Admin 2',
      email: adminConfig.labAdmin2Email,
      user_category: 'STAFF',
      faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
      department_name: 'Department of Research Development',
      is_active: true,
   },

   // ========================================================
   // 3. ACADEMIC STAFF & FACULTY MANAGEMENT
   // ========================================================
   // Academic Staff (Supervisors / Applicants)
   {
      matric_or_staff_id: 'SV_SCI_01',
      full_name: 'Prof. Dr. Tan (SV - Science)',
      email: `${baseEmail}+sv.sci.phys@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Physics',
      position_code: 'STAFF',
      position: 'Lecturer',
      is_active: true,
   },
   {
      matric_or_staff_id: 'SV_PHA_01',
      full_name: 'Dr. Lim (SV - Pharmacy)',
      email: `${baseEmail}+sv.pha.chem@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Pharmacy',
      department_name: 'Department Of Pharmaceutical Chemistry',
      position_code: 'STAFF',
      position: 'Lecturer',
      is_active: true,
   },
   {
      matric_or_staff_id: 'SV_ENG_01',
      full_name: 'Prof. Ir. Dr. Wong (SV - Eng)',
      email: `${baseEmail}+sv.eng.mech@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Engineering',
      department_name: 'Department Of Mechanical Engineering',
      position_code: 'STAFF',
      position: 'Lecturer',
      is_active: true,
   },
   {
      matric_or_staff_id: 'SV_MED_01',
      full_name: 'Dr. Siti (SV - Medicine)',
      email: `${baseEmail}+sv.med.anat@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Medicine',
      department_name: 'Department Of Anatomy',
      position_code: 'STAFF',
      position: 'Lecturer',
      is_active: true,
   },
   {
      matric_or_staff_id: 'STAFF099',
      full_name: 'Mr. David (Staff Applicant)',
      email: `${baseEmail}+staff.sci.chem@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Chemistry',
      position_code: 'STAFF',
      position: 'Lecturer',
      is_active: true,
   },
   // Science - Physics (UG Student 1 Stage 2 option)
   {
      matric_or_staff_id: 'HOD_SCI_PHYS',
      full_name: 'Prof. Dr. HOD Physics',
      email: `${baseEmail}+hod.physics@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Physics',
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   // Science - Deputy Dean UG (UG Student 1 Stage 2 option)
   {
      matric_or_staff_id: 'DDUG_SCI',
      full_name: 'Prof. Dr. Deputy Dean UG (Sci)',
      email: `${baseEmail}+deputydean.ug.sci@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      position_code: 'DEPUTY_DEAN_UG',
      position: 'Deputy Dean (Undergraduate)',
      is_active: true,
   },
   // Pharmacy - Pharmaceutical Chemistry (UG Student 2 Stage 2 option)
   {
      matric_or_staff_id: 'HOD_PHA_CHEM',
      full_name: 'Assoc. Prof. HOD Pharma Chem',
      email: `${baseEmail}+hod.pha.chem@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Pharmacy',
      department_name: 'Department Of Pharmaceutical Chemistry',
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   // Pharmacy - Deputy Dean UG (UG Student 2 Stage 2 option)
   {
      matric_or_staff_id: 'DDUG_PHA',
      full_name: 'Prof. Dr. Deputy Dean UG (Pha)',
      email: `${baseEmail}+deputydean.ug.pha@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Pharmacy',
      position_code: 'DEPUTY_DEAN_UG',
      position: 'Deputy Dean (Undergraduate)',
      is_active: true,
   },
   // Engineering - Mechanical (PG Coursework Stage 2 option)
   {
      matric_or_staff_id: 'HOD_ENG_MECH',
      full_name: 'Prof. Ir. Dr. HOD Mechanical',
      email: `${baseEmail}+hod.eng.mech@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Engineering',
      department_name: 'Department Of Mechanical Engineering',
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   // Engineering - Deputy Dean PG (PG Coursework Stage 2 option)
   {
      matric_or_staff_id: 'DDPG_ENG',
      full_name: 'Prof. Dr. Deputy Dean PG (Eng)',
      email: `${baseEmail}+deputydean.pg.eng@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Engineering',
      position_code: 'DEPUTY_DEAN_PG',
      position: 'Deputy Dean (Postgraduate)',
      is_active: true,
   },
   // Medicine - Anatomy (PG Research Stage 2 option)
   {
      matric_or_staff_id: 'HOD_MED_ANAT',
      full_name: 'Prof. Dr. HOD Anatomy',
      email: `${baseEmail}+hod.med.anat@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Medicine',
      department_name: 'Department Of Anatomy',
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   // Medicine - Deputy Dean PG (PG Research Stage 2 option)
   {
      matric_or_staff_id: 'DDPG_MED',
      full_name: 'Prof. Dr. Deputy Dean PG (Med)',
      email: `${baseEmail}+deputydean.pg.med@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Medicine',
      position_code: 'DEPUTY_DEAN_PG',
      position: 'Deputy Dean (Postgraduate)',
      is_active: true,
   },
   // Science - Chemistry (Staff Stage 1 option)
   {
      matric_or_staff_id: 'HOD_SCI_CHEM',
      full_name: 'Prof. Dr. HOD Chemistry',
      email: `${baseEmail}+hod.chemistry@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Chemistry',
      position_code: 'HOD',
      position: 'Head of Department',
      is_active: true,
   },
   // Science - Dean (Staff Stage 2 option)
   {
      matric_or_staff_id: 'DEAN_SCI',
      full_name: 'Prof. Dr. Dean of Science',
      email: `${baseEmail}+dean.sci@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      position_code: 'DEAN',
      position: 'Dean',
      is_active: true,
   },
   // Pharmacy - Dean
   {
      matric_or_staff_id: 'DEAN_PHA',
      full_name: 'Prof. Dr. Dean of Pharmacy',
      email: `${baseEmail}+dean.pha@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Pharmacy',
      position_code: 'DEAN',
      position: 'Dean',
      is_active: true,
   },
   // Medicine - Deputy Dean Research
   {
      matric_or_staff_id: 'DDRES_MED',
      full_name: 'Prof. Dr. Deputy Dean Research (Med)',
      email: `${baseEmail}+deputydean.res.med@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Medicine',
      position_code: 'DEPUTY_DEAN_RESEARCH',
      position: 'Deputy Dean (Research & Development)',
      is_active: true,
   },
   // Science - Director
   {
      matric_or_staff_id: 'DIR_SCI',
      full_name: 'Prof. Dr. Director (Sci Research)',
      email: `${baseEmail}+director.sci@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      position_code: 'DIRECTOR',
      position: 'Director',
      is_active: true,
   },
   // Science - Executive Director
   {
      matric_or_staff_id: 'EXECDIR_SCI',
      full_name: 'Prof. Dr. Executive Director',
      email: `${baseEmail}+execdirector.sci@gmail.com`,
      user_category: 'STAFF',
      faculty_name: 'Faculty of Science',
      position_code: 'EXECUTIVE_DIRECTOR',
      position: 'Executive Director',
      is_active: true,
   },
];

// Preserves backward compatibility for modules querying staff
export const MOCK_UM_STAFF_LIST: MockUmStaff[] = MOCK_UM_USER_LIST.filter(
   (u) => u.user_category === 'STAFF',
) as MockUmStaff[];


