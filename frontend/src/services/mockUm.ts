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
   position_code?: UmPositionCode;
   position?: string;
   is_active: boolean;
}

export interface MockUmStaff {
   full_name: string;
   email: string;
   faculty_name: string;
   department_name?: string;
   position_code?: UmPositionCode;
   position?: string;
   matric_or_staff_id?: string;
   user_category?: UmUserCategory;
   is_active?: boolean;
}

export interface PositionOption {
   code: UmPositionCode;
   title: string;
}

export interface UserFilterParams {
   user_category?: UmUserCategory;
   faculty_name?: string;
   department_name?: string;
   position_code?: string;
   search?: string;
   is_active?: boolean;
}

export interface StaffFilterParams extends UserFilterParams {}

export const getMockUmUsersList = (filter?: UserFilterParams) => {
   return api.get<MockUmUser[]>('/mock-um/users', {
      params: filter,
   });
};

export const getMockUmUserByEmail = (email: string) => {
   return api.get<MockUmUser>(`/mock-um/users/by-email/${encodeURIComponent(email)}`);
};

export const getMockUmUserById = (id: string) => {
   return api.get<MockUmUser>(`/mock-um/users/by-id/${encodeURIComponent(id)}`);
};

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


