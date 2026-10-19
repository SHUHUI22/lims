import axios from 'axios';
import { getToken } from './auth.storage';

export const backendOrigin = import.meta.env.VITE_API_URL || 
   `${window.location.protocol}//${window.location.hostname}:3000`;

export const resolveAssetUrl = (value?: any) => {
   if (!value) return '';
   const str = typeof value === 'string' ? value : value?.file_url || value?.url || '';
   if (!str || typeof str !== 'string') return '';
   return str.startsWith('http://') || str.startsWith('https://')
      ? str
      : `${backendOrigin}${str}`;
};

const api = axios.create({
   baseURL: backendOrigin,
});

// attach token automatically
api.interceptors.request.use((config) => {
   const token = getToken();

   if (token) {
      config.headers.Authorization = `Bearer ${token}`;
   }

   return config;
});

// Register
export const registerUser = (data: any) => {
   return api.post('/auth/register', data);
};

// Login
export const loginExternalUser = (data: any) => {
   return api.post('/auth/login-external', data);
};

// Forgot password
export const forgotPassword = (data: any) => {
   return api.post('/auth/forgot-password', data);
};

// Reset password
export const resetPassword = (data: any) => {
   return api.post('/auth/reset-password', data);
};

// Dev login & personas
export interface DevPersona {
   persona_id: string;
   category: 'APPLICANT' | 'APPROVER' | 'ADMIN';
   full_name: string;
   email: string;
   role: string;
   faculty_name?: string;
   department_name?: string;
   matric_or_staff_id: string;
   position_code?: string;
   position?: string | null;
}

export const getDevPersonas = () => {
   return api.get<DevPersona[]>('/auth/dev-personas');
};

export const devLogin = (persona_id: string) => {
   return api.post<{
      access_token: string;
      user: {
         user_id: string;
         full_name: string;
         email: string;
         role: any;
         faculty_id?: string;
         department_id?: string;
      };
   }>('/auth/dev-login', { persona_id });
};

export default api;
