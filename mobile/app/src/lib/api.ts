import type { ActionError, ActionResult } from '@/lib/types';
import { API_BASE, IS_DEMO } from '@/lib/config';
import { demoRespond } from '@/lib/demo';

/**
 * The one place the app talks to `/api` (mirrors client/src/lib/api.ts): JSON in,
 * the `{ ok, data | error }` envelope out. The session is a bearer token from the
 * secure store, never a cookie, so the server treats every request as native.
 */
export class ApiError extends Error {
  readonly code: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(error: ActionError) {
    super(error.fieldErrors ? Object.values(error.fieldErrors)[0]?.[0] ?? error.message : error.message);
    this.name = 'ApiError';
    this.code = error.code;
    this.fieldErrors = error.fieldErrors;
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(value: string | null) {
  token = value;
}

/** Called when the server says the saved session is no longer valid. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function request<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  if (IS_DEMO) return demoRespond(path, body) as T;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError({ code: 'NETWORK', message: 'Can’t reach EntraSave. Check your connection and try again.' });
  }

  let envelope: ActionResult<T> | null = null;
  try {
    envelope = (await response.json()) as ActionResult<T>;
  } catch {
    envelope = null;
  }
  if (envelope?.ok) return envelope.data;
  const error = envelope && !envelope.ok ? envelope.error : { code: 'INTERNAL', message: `Request failed (${response.status}).` };
  if (error.code === 'UNAUTHENTICATED' && token) onUnauthorized?.();
  throw new ApiError(error);
}

export function post<T>(path: string, input: unknown = {}): Promise<T> {
  return request<T>(path, 'POST', input);
}

export function get<T>(path: string): Promise<T> {
  return request<T>(path, 'GET');
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return error instanceof ApiError ? error.message : fallback;
}
