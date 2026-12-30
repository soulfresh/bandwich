import type { z } from 'zod';
import { ApiError } from './errors.js';
import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
  HealthResponseSchema,
  type AuthSessionResponse,
  type HealthResponse,
} from './schemas.js';

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  fetch?: typeof fetch;
}

export interface ApiClient {
  health(): Promise<HealthResponse>;
  /** Exchange the token from `getToken` for the caller's user id. */
  login(): Promise<AuthSessionResponse>;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const base = options.baseUrl.replace(/\/+$/, '');

  async function request<T>(path: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('accept', 'application/json');
    if (init.body !== undefined) headers.set('content-type', 'application/json');
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.set('authorization', `Bearer ${token}`);

    const res = await fetchImpl(`${base}${path}`, { ...init, headers });
    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      // Non-JSON body: leave json undefined.
    }

    if (!res.ok) {
      const envelope = ErrorEnvelopeSchema.safeParse(json);
      if (envelope.success) {
        throw new ApiError(res.status, envelope.data.error.code, envelope.data.error.message);
      }
      throw new ApiError(res.status, 'http_error', `Request failed with status ${res.status}`);
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new ApiError(
        res.status,
        'invalid_response',
        'Response did not match the expected schema',
      );
    }
    return parsed.data;
  }

  return {
    health: () => request('/health', { method: 'GET' }, HealthResponseSchema),
    login: () =>
      request(
        '/v1/auth/login',
        { method: 'POST', body: JSON.stringify(AuthSessionRequestSchema.parse({})) },
        AuthSessionResponseSchema,
      ),
  };
}
