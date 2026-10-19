import api from './auth.api';

export type ProfileResponse = {
   user_id: string;
   full_name: string;
   email: string;
   role: string;
   contact_number: string | null;
   is_active: boolean;
   created_at: string;
   updated_at: string;
   faculty: string | null;
   department: string | null;
   matric_or_staff_id: string | null;
   position: string | null;
};

export const getProfile = () => {
   return api.get<ProfileResponse>('/profile');
};

export const updateProfile = (data: { contact_number?: string }) => {
   return api.patch<{ code: string; profile: ProfileResponse }>('/profile', data);
};
