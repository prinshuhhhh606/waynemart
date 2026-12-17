import axios from 'axios';

const PROD_API_URL = 'https://waynemart.onrender.com/api/v1';
const PROD_SOCKET_URL = 'https://waynemart.onrender.com';

export const API_BASE =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : PROD_API_URL);
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : PROD_SOCKET_URL);
export const BACKEND_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');

export function resolveMediaUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/uploads/')) return `${BACKEND_ORIGIN}${trimmed}`;
  if (trimmed.startsWith('uploads/')) return `${BACKEND_ORIGIN}/${trimmed}`;
  return trimmed;
}

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 35000,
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
