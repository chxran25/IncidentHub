import { queryClient } from './queryClient.js';

// Error thrown for any non-2xx response. Mirrors the server's error shape:
// { error: { code, message, details } }.
export class ApiError extends Error {
  constructor(status, { code, message, details } = {}) {
    super(message || `Request failed (${status})`);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Thin wrapper around fetch: JSON in, JSON out, errors as ApiError.
// The auth cookie is sent automatically (same origin via the Vite proxy).
export async function apiFetch(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // Session expired mid-use: clear the cached user so ProtectedRoute
    // sends them to /login. (/auth/* handle their own 401s.)
    if (res.status === 401 && !path.startsWith('/auth/')) {
      queryClient.setQueryData(['me'], null);
    }
    throw new ApiError(res.status, data.error);
  }
  return data;
}

// Turns a filters object into "?a=1&b=2", skipping empty values.
function toQuery(params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  auth: {
    me: () => apiFetch('/auth/me'),
    login: (body) => apiFetch('/auth/login', { method: 'POST', body }),
    register: (body) => apiFetch('/auth/register', { method: 'POST', body }),
    logout: () => apiFetch('/auth/logout', { method: 'POST' }),
  },
  incidents: {
    list: (params) => apiFetch(`/incidents${toQuery(params)}`),
    get: (id) => apiFetch(`/incidents/${id}`),
    create: (body) => apiFetch('/incidents', { method: 'POST', body }),
    update: (id, body) => apiFetch(`/incidents/${id}`, { method: 'PATCH', body }),
    changeStatus: (id, body) => apiFetch(`/incidents/${id}/status`, { method: 'POST', body }),
    addNote: (id, body) => apiFetch(`/incidents/${id}/notes`, { method: 'POST', body }),
    remove: (id) => apiFetch(`/incidents/${id}`, { method: 'DELETE' }),
  },
  services: {
    list: () => apiFetch('/services'),
    create: (body) => apiFetch('/services', { method: 'POST', body }),
    update: (id, body) => apiFetch(`/services/${id}`, { method: 'PATCH', body }),
    remove: (id) => apiFetch(`/services/${id}`, { method: 'DELETE' }),
  },
  users: {
    assignable: () => apiFetch('/users/assignable'),
  },
  stats: {
    summary: () => apiFetch('/stats/summary'),
  },
};
