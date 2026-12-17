import axios from 'axios';

export const API_BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : '/api/v1');
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : window.location.origin);

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('waynemart_customer_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      const refreshToken = localStorage.getItem('waynemart_customer_refresh');
      if (refreshToken) {
        original._retry = true;
        try {
          const r = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
          const { accessToken, refreshToken: nextRefresh } = r.data.data;
          localStorage.setItem('waynemart_customer_token', accessToken);
          localStorage.setItem('waynemart_customer_refresh', nextRefresh);
          original.headers.Authorization = `Bearer ${accessToken}`;
          return api(original);
        } catch {
          localStorage.removeItem('waynemart_customer_token');
          localStorage.removeItem('waynemart_customer_refresh');
        }
      }
    }
    return Promise.reject(error);
  }
);
