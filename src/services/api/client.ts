import { env } from '@/config/env';

export class ApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status: number, code = 'API_ERROR', retryable = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
  token?: string | null;
  onSessionExpired?: () => void;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = env.VITE_API_BASE_URL.replace(/\/$/, '');
  const url = `${baseUrl}${path}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 401) {
    options.onSessionExpired?.();
    throw new ApiError('Your session expired. Please sign in again.', 401, 'SESSION_EXPIRED', false);
  }

  if (response.status === 429) {
    throw new ApiError('Too many requests. Please wait a moment.', 429, 'RATE_LIMITED', true);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errData = (await response.json()) as { message?: string; code?: string };
      if (errData.message) message = errData.message;
    } catch {
      // Ignore parse failures on non-JSON error responses
    }
    throw new ApiError(message, response.status, 'SERVER_ERROR', response.status >= 500);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
