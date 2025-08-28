import axios, { AxiosError } from 'axios';
import { API } from './endpoints';
import { getAccessToken, getRefreshToken, setTokens, clearTokens } from '../features/auth/tokenStorage';

export const baseURL = import.meta.env.VITE_API_BASE || 'http://localhost:4000';

export const http = axios.create({
  baseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

// Attach access token
http.interceptors.request.use((config) => {
  const access = getAccessToken();
  if (access) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${access}`;
  }
  return config;
});

// Refresh on 401 once
http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const original = error.config as any;
    if (status === 401 && !original?._retry) {
      const refresh = getRefreshToken();
      if (!refresh) {
        clearTokens();
        return Promise.reject(error);
      }
      try {
        original._retry = true;
        const { data } = await axios.post(
          baseURL + API.auth.refresh,
          { refreshToken: refresh },
          { headers: { 'Content-Type': 'application/json' } }
        );
        setTokens(data.accessToken, data.refreshToken);
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return axios(original);
      } catch (e) {
        clearTokens();
        return Promise.reject(e);
      }
    }
    return Promise.reject(error);
  }
);
