import type { ApiPage, Booking, Notification, Resource, User } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const PREFIX = '/api/v1';
let accessToken: string | null = null;
let refreshing: Promise<{ accessToken: string; user: User } | null> | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown[];
  constructor(status: number, code: string, message: string, details: unknown[] = []) {
    super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.details = details;
  }
}

export function setAccessToken(token: string | null) { accessToken = token; }
export function getAccessToken() { return accessToken; }

async function raw<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(`${API_BASE}${PREFIX}${path}`, { ...init, headers, credentials: 'include' });
  if (response.status === 401 && retry && path !== '/auth/refresh' && path !== '/auth/login') {
    const session = await refreshSession();
    if (session) return raw<T>(path, init, false);
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false) {
    throw new ApiError(response.status, payload?.error?.code || 'REQUEST_FAILED', payload?.error?.message || 'Something went wrong. Please try again.', payload?.error?.details || []);
  }
  return payload?.data as T;
}

export async function refreshSession(): Promise<{ accessToken: string; user: User } | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const response = await fetch(`${API_BASE}${PREFIX}/auth/refresh`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) { accessToken = null; return null; }
      const session = payload.data as { accessToken: string; user: User };
      accessToken = session.accessToken;
      return session;
    } catch { accessToken = null; return null; }
  })();
  try { return await refreshing; } finally { refreshing = null; }
}

export const api = {
  get: <T,>(path: string) => raw<T>(path),
  post: <T,>(path: string, body?: unknown, headers?: Record<string, string>) => raw<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body), headers }),
  patch: <T,>(path: string, body?: unknown) => raw<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: <T,>(path: string) => raw<T>(path, { method: 'DELETE' }),
};

export const endpoints = {
  me: () => api.get<User>('/auth/me'),
  login: (email: string, password: string) => api.post<{ accessToken: string; user: User }>('/auth/login', { email, password }),
  register: (fullName: string, email: string, password: string, requestedRole: 'STUDENT' | 'FACULTY') => api.post<{ message: string }>('/auth/register', { fullName, email, password, requestedRole }),
  verifyEmail: (email: string, code: string) => api.post<{ message: string }>('/auth/verify-email', { email, code }),
  resendVerification: (email: string) => api.post<{ message: string }>('/auth/resend-verification', { email }),
  forgotPassword: (email: string) => api.post<{ message: string }>('/auth/password/forgot', { email }),
  resetPassword: (email: string, code: string, newPassword: string) => api.post<{ message: string }>('/auth/password/reset', { email, code, newPassword }),
  logout: () => api.post<void>('/auth/logout'),
  resources: (params = '') => api.get<ApiPage<Resource>>(`/resources${params}`),
  resource: (id: string) => api.get<Resource & { hours?: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[] }>(`/resources/${id}`),
  availability: (id: string, date: string) => api.get<any>(`/resources/${id}/availability?date=${date}`),
  myBookings: (tab = 'all') => api.get<ApiPage<Booking>>(`/bookings/me?tab=${tab}`),
  approvals: () => api.get<any[]>('/bookings/approvals'),
  myWaitlist: () => api.get<any[]>('/waitlist/me'),
  notifications: () => api.get<{ items: Notification[]; unreadCount: number }>('/notifications'),
};

export function apiUrl(path: string) { return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`; }

export async function openRealtimeStream(onEvent: (event: string, data: any) => void, signal: AbortSignal) {
  const response = await fetch(`${API_BASE}${PREFIX}/realtime/stream`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    credentials: 'include', signal,
  });
  if (!response.ok || !response.body) throw new Error('Realtime stream unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (!signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
      const event = frame.split('\n').find((line) => line.startsWith('event:'))?.slice(6).trim() || 'message';
      const data = frame.split('\n').find((line) => line.startsWith('data:'))?.slice(5).trim();
      if (data) { try { onEvent(event, JSON.parse(data)); } catch { /* ignore malformed event */ } }
      boundary = buffer.indexOf('\n\n');
    }
  }
  reader.releaseLock();
}

export type { ApiPage, Booking, Notification, Resource, User };
