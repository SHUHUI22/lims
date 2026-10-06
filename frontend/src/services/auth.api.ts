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

export default api;
