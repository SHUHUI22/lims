export type UmPositionCode =
   | 'DEAN'
   | 'DEPUTY_DEAN_UG'
   | 'DEPUTY_DEAN_PG'
   | 'DEPUTY_DEAN_RESEARCH'
   | 'HOD'
   | 'DIRECTOR'
   | 'EXECUTIVE_DIRECTOR'
   | 'STAFF';

export interface MockUmStaff {
   full_name: string;
   email: string;
   faculty_name: string;
   department_name?: string;
   position_code: UmPositionCode;
   position: string;
}

const baseEmail = process.env.DEV_NOTIFICATION_BASE_EMAIL || 'gohshuhui22';

export const MOCK_UM_STAFF_LIST: MockUmStaff[] = [
   // 0. Academic Staff (Supervisors / Applicants)
   {
      full_name: 'Prof. Dr. Tan (SV - Science)',
      email: `${baseEmail}+sv.sci.phys@gmail.com`,
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Physics',
      position_code: 'STAFF',
      position: 'Lecturer',
   },
   {
      full_name: 'Dr. Lim (SV - Pharmacy)',
      email: `${baseEmail}+sv.pha.chem@gmail.com`,
      faculty_name: 'Faculty of Pharmacy',
      department_name: 'Department Of Pharmaceutical Chemistry',
      position_code: 'STAFF',
      position: 'Lecturer',
   },
   {
      full_name: 'Prof. Ir. Dr. Wong (SV - Eng)',
      email: `${baseEmail}+sv.eng.mech@gmail.com`,
      faculty_name: 'Faculty of Engineering',
      department_name: 'Department Of Mechanical Engineering',
      position_code: 'STAFF',
      position: 'Lecturer',
   },
   {
      full_name: 'Dr. Siti (SV - Medicine)',
      email: `${baseEmail}+sv.med.anat@gmail.com`,
      faculty_name: 'Faculty of Medicine',
      department_name: 'Department Of Anatomy',
      position_code: 'STAFF',
      position: 'Lecturer',
   },
   {
      full_name: 'Mr. David (Staff Applicant)',
      email: `${baseEmail}+staff.sci.chem@gmail.com`,
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Chemistry',
      position_code: 'STAFF',
      position: 'Lecturer',
   },
   // 1. Science - Physics (UG Student 1 Stage 2 option)
   {
      full_name: 'Prof. Dr. HOD Physics',
      email: `${baseEmail}+hod.physics@gmail.com`,
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Physics',
      position_code: 'HOD',
      position: 'Head of Department',
   },
   // 2. Science - Deputy Dean UG (UG Student 1 Stage 2 option)
   {
      full_name: 'Prof. Dr. Deputy Dean UG (Sci)',
      email: `${baseEmail}+deputydean.ug.sci@gmail.com`,
      faculty_name: 'Faculty of Science',
      position_code: 'DEPUTY_DEAN_UG',
      position: 'Deputy Dean (Undergraduate)',
   },
   // 3. Pharmacy - Pharmaceutical Chemistry (UG Student 2 Stage 2 option)
   {
      full_name: 'Assoc. Prof. HOD Pharma Chem',
      email: `${baseEmail}+hod.pha.chem@gmail.com`,
      faculty_name: 'Faculty of Pharmacy',
      department_name: 'Department Of Pharmaceutical Chemistry',
      position_code: 'HOD',
      position: 'Head of Department',
   },
   // 4. Pharmacy - Deputy Dean UG (UG Student 2 Stage 2 option)
   {
      full_name: 'Prof. Dr. Deputy Dean UG (Pha)',
      email: `${baseEmail}+deputydean.ug.pha@gmail.com`,
      faculty_name: 'Faculty of Pharmacy',
      position_code: 'DEPUTY_DEAN_UG',
      position: 'Deputy Dean (Undergraduate)',
   },
   // 5. Engineering - Mechanical (PG Coursework Stage 2 option)
   {
      full_name: 'Prof. Ir. Dr. HOD Mechanical',
      email: `${baseEmail}+hod.eng.mech@gmail.com`,
      faculty_name: 'Faculty of Engineering',
      department_name: 'Department Of Mechanical Engineering',
      position_code: 'HOD',
      position: 'Head of Department',
   },
   // 6. Engineering - Deputy Dean PG (PG Coursework Stage 2 option)
   {
      full_name: 'Prof. Dr. Deputy Dean PG (Eng)',
      email: `${baseEmail}+deputydean.pg.eng@gmail.com`,
      faculty_name: 'Faculty of Engineering',
      position_code: 'DEPUTY_DEAN_PG',
      position: 'Deputy Dean (Postgraduate)',
   },
   // 7. Medicine - Anatomy (PG Research Stage 2 option)
   {
      full_name: 'Prof. Dr. HOD Anatomy',
      email: `${baseEmail}+hod.med.anat@gmail.com`,
      faculty_name: 'Faculty of Medicine',
      department_name: 'Department Of Anatomy',
      position_code: 'HOD',
      position: 'Head of Department',
   },
   // 8. Medicine - Deputy Dean PG (PG Research Stage 2 option)
   {
      full_name: 'Prof. Dr. Deputy Dean PG (Med)',
      email: `${baseEmail}+deputydean.pg.med@gmail.com`,
      faculty_name: 'Faculty of Medicine',
      position_code: 'DEPUTY_DEAN_PG',
      position: 'Deputy Dean (Postgraduate)',
   },
   // 9. Science - Chemistry (Staff Stage 1 option)
   {
      full_name: 'Prof. Dr. HOD Chemistry',
      email: `${baseEmail}+hod.chemistry@gmail.com`,
      faculty_name: 'Faculty of Science',
      department_name: 'Department Of Chemistry',
      position_code: 'HOD',
      position: 'Head of Department',
   },
   // 10. Science - Dean (Staff Stage 2 option)
   {
      full_name: 'Prof. Dr. Dean of Science',
      email: `${baseEmail}+dean.sci@gmail.com`,
      faculty_name: 'Faculty of Science',
      position_code: 'DEAN',
      position: 'Dean',
   },
   // 11. Pharmacy - Dean
   {
      full_name: 'Prof. Dr. Dean of Pharmacy',
      email: `${baseEmail}+dean.pha@gmail.com`,
      faculty_name: 'Faculty of Pharmacy',
      position_code: 'DEAN',
      position: 'Dean',
   },
   // 12. Medicine - Deputy Dean Research
   {
      full_name: 'Prof. Dr. Deputy Dean Research (Med)',
      email: `${baseEmail}+deputydean.res.med@gmail.com`,
      faculty_name: 'Faculty of Medicine',
      position_code: 'DEPUTY_DEAN_RESEARCH',
      position: 'Deputy Dean (Research & Development)',
   },
   // 13. Science - Director
   {
      full_name: 'Prof. Dr. Director (Sci Research)',
      email: `${baseEmail}+director.sci@gmail.com`,
      faculty_name: 'Faculty of Science',
      position_code: 'DIRECTOR',
      position: 'Director',
   },
   // 14. Science - Executive Director
   {
      full_name: 'Prof. Dr. Executive Director',
      email: `${baseEmail}+execdirector.sci@gmail.com`,
      faculty_name: 'Faculty of Science',
      position_code: 'EXECUTIVE_DIRECTOR',
      position: 'Executive Director',
   },
];
