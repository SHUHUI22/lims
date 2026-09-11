import api from './auth.api';

export type LaboratorySummary = {
   lab_id: string;
   faculty_id: string;
   faculty_name: string;
   department_id: string;
   department_name: string;
   lab_name: string;
   location: string;
   equipment_count: number;
};

export type CreateLaboratoryPayload = {
   faculty_id: string;
   department_id: string;
   lab_name: string;
   location: string;
};

export type FacultyOption = {
   faculty_id: string;
   faculty_name: string;
};

export type DepartmentOption = {
   department_id: string;
   department_name: string;
   faculty_id?: string;
};

export type UpdateLaboratoryPayload = Partial<CreateLaboratoryPayload>;

export type PaginatedResult<T> = {
   data: T[];
   total: number;
   page: number;
   pageSize: number;
};

export type ManageLabsResponse<T> = {
   code?: string;
   lab?: T;
   labs?: T[];
};

export const getLabs = (page = 1, pageSize = 20, q = '') => {
   return api.get<PaginatedResult<LaboratorySummary>>('/manage-labs', {
      params: { page, pageSize, q: q || undefined },
   });
};

export const getAvailableLabs = () => {
   return api.get<LaboratorySummary[]>('/manage-labs/available');
};

export const getFaculties = () => {
   return api.get<FacultyOption[]>('/manage-labs/faculties');
};

export const getDepartments = (facultyId?: string) => {
   return api.get<DepartmentOption[]>('/manage-labs/departments', {
      params: { faculty_id: facultyId || undefined },
   });
};

export const createLab = (data: CreateLaboratoryPayload) => {
   return api.post<ManageLabsResponse<LaboratorySummary>>('/manage-labs', data);
};

export const updateLab = (labId: string, data: UpdateLaboratoryPayload) => {
   return api.patch<ManageLabsResponse<LaboratorySummary>>(`/manage-labs/${labId}`, data);
};

export const deleteLab = (labId: string) => {
   return api.delete<ManageLabsResponse<LaboratorySummary>>(`/manage-labs/${labId}`);
};

export const listLabAdmins = (labId: string) => {
   return api.get(`/manage-labs/${labId}/admins`);
};

export const assignLabAdmin = (labId: string, userId: string) => {
   return api.post(`/manage-labs/${labId}/admins`, { user_id: userId });
};

export const unassignLabAdmin = (labId: string, userId: string) => {
   return api.delete(`/manage-labs/${labId}/admins/${userId}`);
};
