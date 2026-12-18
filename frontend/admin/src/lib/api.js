import axios from 'axios';

const PROD_API_URL = 'https://waynemart.onrender.com/api/v1';
const PROD_SOCKET_URL = 'https://waynemart.onrender.com';

function normalizeApiBase(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return PROD_API_URL;
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export const API_BASE = normalizeApiBase(
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api/v1' : PROD_API_URL)
);
export const SOCKET_URL =
  String(import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : PROD_SOCKET_URL))
    .trim()
    .replace(/\/+$/, '');
export const BACKEND_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
export const CUSTOMER_PORTAL_URL =
  import.meta.env.VITE_CUSTOMER_URL || (import.meta.env.DEV ? 'http://localhost:5173' : 'https://waynemart-customer.vercel.app');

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
  withCredentials: true,
  headers: { 'x-portal': 'admin' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('waynemart_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (!config.headers['x-portal']) config.headers['x-portal'] = 'admin';
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config || {};
    const url = String(original.url || '');
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (error.response?.status === 401 && !original._retry && !isAuthEndpoint) {
      const refreshToken = localStorage.getItem('waynemart_admin_refresh');
      if (refreshToken || original.headers?.Authorization) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(
                `${API_BASE}/auth/refresh`,
                refreshToken ? { refreshToken } : {},
                { withCredentials: true, headers: { 'x-portal': 'admin' } }
              )
              .then((res) => {
                localStorage.setItem('waynemart_admin_token', res.data.data.accessToken);
                if (res.data.data.refreshToken) {
                  localStorage.setItem('waynemart_admin_refresh', res.data.data.refreshToken);
                }
                return res.data.data.accessToken;
              })
              .catch((refreshErr) => {
                localStorage.removeItem('waynemart_admin_token');
                localStorage.removeItem('waynemart_admin_refresh');
                throw refreshErr;
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const nextAccessToken = await refreshPromise;
          original.headers.Authorization = `Bearer ${nextAccessToken}`;
          return api(original);
        } catch {
          return Promise.reject(error);
        }
      }
    }
    return Promise.reject(error);
  }
);
