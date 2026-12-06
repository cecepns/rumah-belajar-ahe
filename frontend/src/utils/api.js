import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://api.kingcreativestudio.my.id/bimbel-ahe/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ahe_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isAuthRoute = error.config?.url?.includes('/auth/login');
      const isPublicPage = ['/', '/login', '/promo', '/daftar', '/pendaftaran'].includes(window.location.pathname);
      if (!isAuthRoute && !isPublicPage) {
        localStorage.removeItem('ahe_token');
        localStorage.removeItem('ahe_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
