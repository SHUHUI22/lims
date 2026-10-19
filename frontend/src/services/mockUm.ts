import api from './auth.api';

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

export interface PositionOption {
   code: UmPositionCode;
   title: string;
}

export interface StaffFilterParams {
   faculty_name?: string;
   department_name?: string;
   position_code?: string;
   search?: string;
}

export const getMockUmStaffList = (filter?: StaffFilterParams) => {
   return api.get<MockUmStaff[]>('/mock-um/staff', {
      params: filter,
   });
};

export const getMockUmStaffByEmail = (email: string) => {
   return api.get<MockUmStaff>(`/mock-um/staff/by-email/${encodeURIComponent(email)}`);
};

export const getMockUmPositions = () => {
   return api.get<PositionOption[]>('/mock-um/positions');
};
