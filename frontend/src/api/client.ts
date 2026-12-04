import axios, { type InternalAxiosRequestConfig } from "axios";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api";
const ACCESS_TOKEN_KEY = "jobseeker.accessToken";
const REFRESH_TOKEN_KEY = "jobseeker.refreshToken";

export const tokenStorage = {
  getAccess: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
});

interface SessionRequest extends InternalAxiosRequestConfig {
  sessionToken?: string | null;
  retried?: boolean;
}

apiClient.interceptors.request.use((config: SessionRequest) => {
  const sessionToken = tokenStorage.getRefresh();
  if (config.retried && config.sessionToken !== sessionToken) throw new axios.CanceledError();
  config.sessionToken = sessionToken;
  const accessToken = tokenStorage.getAccess();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let pendingRefresh: { token: string; request: Promise<string> } | undefined;

function refreshAccess(token: string): Promise<string> {
  if (pendingRefresh?.token === token) return pendingRefresh.request;
  const request = axios.post<{ data: { access: string } }>(
    `${apiBaseUrl}/auth/token/refresh/`, { refresh: token },
  ).then(({ data }) => {
    if (tokenStorage.getRefresh() !== token) throw new axios.CanceledError();
    tokenStorage.set(data.data.access);
    return data.data.access;
  }).finally(() => {
    if (pendingRefresh?.request === request) pendingRefresh = undefined;
  });
  pendingRefresh = { token, request };
  return request;
}

function expireSession() {
  tokenStorage.clear();
  window.dispatchEvent(new Event("auth:expired"));
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request: SessionRequest | undefined = error.config;
    const isAuthRequest = /\/auth\/(login|register|token\/refresh)\//.test(request?.url ?? "");
    const refreshToken = tokenStorage.getRefresh();

    if (error.response?.status !== 401 || !request || isAuthRequest || request.sessionToken !== refreshToken) {
      throw error;
    }
    if (!refreshToken || request.retried) {
      if (request.headers.Authorization === `Bearer ${tokenStorage.getAccess()}` || !tokenStorage.getAccess()) expireSession();
      throw error;
    }
    request.retried = true;
    try {
      const access = tokenStorage.getAccess();
      if (!access || request.headers.Authorization === `Bearer ${access}`) await refreshAccess(refreshToken);
    } catch (refreshError) {
      if (tokenStorage.getRefresh() === refreshToken && axios.isAxiosError(refreshError) &&
        [400, 401, 403].includes(refreshError.response?.status ?? 0)) expireSession();
      throw refreshError;
    }
    return apiClient(request);
  },
);

export default apiClient;
