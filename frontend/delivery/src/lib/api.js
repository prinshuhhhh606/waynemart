import axios from 'axios';

export const API_BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : '/api/v1');
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : window.location.origin);

export const api = axios.create({ baseURL: API_BASE, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('waynemart_delivery_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      const refreshToken = localStorage.getItem('waynemart_delivery_refresh');
      if (refreshToken) {
        original._retry = true;
        try {
          const res = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
          localStorage.setItem('waynemart_delivery_token', res.data.data.accessToken);
          localStorage.setItem('waynemart_delivery_refresh', res.data.data.refreshToken);
          original.headers.Authorization = `Bearer ${res.data.data.accessToken}`;
          return api(original);
        } catch {
          localStorage.removeItem('waynemart_delivery_token');
        }
      }
    }
    return Promise.reject(error);
  }
);
