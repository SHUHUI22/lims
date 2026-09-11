export type UmPositionCode =
   | 'DEAN'
   | 'DEPUTY_DEAN_UG'
   | 'DEPUTY_DEAN_PG'
   | 'DEPUTY_DEAN_RESEARCH'
   | 'HOD'
   | 'DIRECTOR'
   | 'EXECUTIVE_DIRECTOR';

export interface MockUmStaff {
   full_name: string;
   email: string;
   ptj_code: string;
   faculty_name: string;
   jab_code?: string;
   department_name?: string;
   position_code: UmPositionCode;
   position_title: string;
}

export const MOCK_UM_STAFF_LIST: MockUmStaff[] = [
   {
      full_name: 'Prof. Dr. ABC',
      email: 'example@um.edu.my',
      ptj_code: 'S',
      faculty_name: 'Faculty of Science',
      position_code: 'DEAN',
      position_title: 'Dean',
   },
   {
      full_name: 'Prof. Dr. XYZ',
      email: 'xyz@um.edu.my',
      ptj_code: 'S',
      jab_code: 'S07',
      faculty_name: 'Faculty of Science',
      department_name: 'Department of Physics',
      position_code: 'HOD',
      position_title: 'Head of Department',
   },
];
