import { getSession, signOutIfToken } from '../auth/session';
import { API_URL } from '../config';
import { trackRequest } from './slow';

/** `status` is 0 when no usable response arrived (offline, timeout, CORS). */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Long enough for a sleeping free-tier server to start. */
const TIMEOUT_MS = 90_000;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

async function call<T>(
  method: Method,
  path: string,
  body: unknown,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const token = getSession()?.token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const finished = trackRequest();

  try {
    const response = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      if (response.status === 401 && token) signOutIfToken(token);
      throw new ApiError(response.status, await errorDetail(response));
    }
    return await read(response);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError(0, 'The server took too long to respond.');
    }
    if (error instanceof SyntaxError) {
      throw new ApiError(0, 'The server sent an unexpected response.');
    }
    throw new ApiError(0, 'Could not reach the server. Check your connection.');
  } finally {
    clearTimeout(timeout);
    finished();
  }
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') {
      return data.detail;
    }
  } catch {
    // Not JSON, e.g. a proxy error page while the server is starting.
  }
  if (response.status >= 500) return 'The server had a problem. Try again in a moment.';
  return `Request failed (${response.status}).`;
}

const json = <T>(response: Response) => response.json() as Promise<T>;

export const getJson = <T>(path: string) => call<T>('GET', path, undefined, json<T>);

export const sendJson = <T>(method: Method, path: string, body?: unknown) =>
  call<T>(method, path, body, json<T>);

export const sendNoContent = (method: Method, path: string) =>
  call<void>(method, path, undefined, async () => {});

export const getBlob = (path: string) =>
  call<Blob>('GET', path, undefined, (response) => response.blob());

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';

/** True when a write may or may not have reached the database. */
export const isUncertain = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.status >= 500);

export const hasStatus = (error: unknown, ...statuses: number[]) =>
  error instanceof ApiError && statuses.includes(error.status);
