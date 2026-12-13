import api from './auth.api';

// The UM directory, through the backend's /um-directory routes. Nothing here names the mock directory,
// so these pages stay the same when the backend switches to UM's real directory.

export type UmPositionCode =
   | 'DEAN'
   | 'DEPUTY_DEAN_UG'
   | 'DEPUTY_DEAN_PG'
   | 'DEPUTY_DEAN_RESEARCH'
   | 'HOD'
   | 'DIRECTOR'
   | 'EXECUTIVE_DIRECTOR'
   | 'STAFF';

export type UmUserCategory = 'UG_STUDENT' | 'PG_COURSEWORK_STUDENT' | 'PG_RESEARCH_STUDENT' | 'STAFF';

export interface UmStaff {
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

export interface StaffFilterParams {
   faculty_name?: string;
   department_name?: string;
   position_code?: string;
   search?: string;
}

export const getUmStaffList = (filter?: StaffFilterParams) => {
   return api.get<UmStaff[]>('/um-directory/staff', {
      params: filter,
   });
};

export const getUmPositions = () => {
   return api.get<PositionOption[]>('/um-directory/positions');
};
