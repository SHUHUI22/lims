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

export type { FacultyOption, DepartmentOption } from './faculty';
export { getFaculties, getDepartments } from './faculty';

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

export const getLabs = (page = 1, pageSize = 20, q = '', faculty_id = '') => {
   return api.get<PaginatedResult<LaboratorySummary>>('/manage-labs', {
      params: {
         page,
         pageSize,
         q: q || undefined,
         faculty_id: faculty_id && faculty_id !== 'ALL' ? faculty_id : undefined,
      },
   });
};

export const getAvailableLabs = () => {
   return api.get<LaboratorySummary[]>('/manage-labs/available');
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

export type LabAdminCandidate = {
   user_id: string;
   full_name: string;
   email: string;
   internal_user?: { matric_or_staff_id?: string };
};

// Lab admins that can be added to a lab (leaves out the ones already in labId)
export const searchLabAdminCandidates = (q = '', limit = 20, offset = 0, labId?: string) => {
   return api.get<LabAdminCandidate[]>('/manage-labs/admin-candidates', {
      params: { q: q || undefined, limit, offset, lab_id: labId || undefined },
   });
};
