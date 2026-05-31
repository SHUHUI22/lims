import api from './auth.api';

export type InternalUserSearchItem = {
   user_id: string;
   full_name: string;
   email: string;
   internal_user?: { matric_or_staff_id?: string };
};

export const searchInternalUsers = (q = '', limit = 20, offset = 0) => {
   return api.get<InternalUserSearchItem[]>('/directory', {
      params: { role: 'INTERNAL', q: q || undefined, limit, offset },
   });
};

export default {};
