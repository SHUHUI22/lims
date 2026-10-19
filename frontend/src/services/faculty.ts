import api from './auth.api';

export interface DepartmentOption {
   department_id: string;
   department_name: string;
   faculty_id?: string;
}

export interface FacultyOption {
   faculty_id: string;
   faculty_name: string;
}

export interface FacultyWithDepartments extends FacultyOption {
   departments?: DepartmentOption[];
}

export const getFaculties = (includeDepartments = false) => {
   return api.get<FacultyWithDepartments[]>('/faculties', {
      params: includeDepartments ? { include_departments: true } : undefined,
   });
};

export const getDepartments = (facultyId?: string) => {
   return api.get<DepartmentOption[]>('/faculties/departments', {
      params: { faculty_id: facultyId || undefined },
   });
};
