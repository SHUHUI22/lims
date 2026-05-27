import axios from 'axios';

const API = 'http://localhost:3000';

const api = axios.create({
   baseURL: API,
});

// attach token automatically
api.interceptors.request.use((config) => {
   const token = localStorage.getItem('token');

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
