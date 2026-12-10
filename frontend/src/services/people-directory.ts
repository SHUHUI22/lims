import api from './auth.api';

export type InternalUserSearchItem = {
   user_id: string;
   full_name: string;
   email: string;
   internal_user?: { matric_or_staff_id?: string };
};

export const searchInternalUsers = (q = '', limit = 20, offset = 0, labId?: string) => {
   const params = { role: 'INTERNAL', q: q || undefined, limit, offset, labId: labId || undefined };

   return api.get<InternalUserSearchItem[]>('/people-directory', { params });
};

export default {};
