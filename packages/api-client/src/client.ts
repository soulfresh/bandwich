import { hc } from 'hono/client';
import type { z } from 'zod';
import type { AppType } from '@bandwich/api/app-type';
import {
  ErrorEnvelopeSchema,
  HealthResponseSchema,
  LoginResponseSchema,
  SignupResponseSchema,
  type HealthResponse,
  type LoginResponse,
  type SignupRequest,
  type SignupResponse,
} from '@bandwich/api-schemas';
import { ApiError } from './errors.js';

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  fetch?: typeof fetch;
}

/** Written out, not inferred, so that the API's types do not reach the app. */
export interface ApiClient {
  health(): Promise<HealthResponse>;
  /** Exchange the token from `getToken` for the caller's user id. */
  login(): Promise<LoginResponse>;
  signup(body: SignupRequest): Promise<SignupResponse>;
}

/** The body of a route's success response. */
type OkBody<Res> = Res extends { status: 200 | 201; json(): Promise<infer Body> } ? Body : never;

/**
 * Wait for a call and check its body, because an installed app can be older
 * than the API it calls. `schema` must match the route's success response.
 */
async function parse<Res extends Pick<Response, 'ok' | 'status' | 'text'>>(
  call: Promise<Res>,
  schema: z.ZodType<OkBody<Res>>,
): Promise<OkBody<Res>> {
  const res = await call;
  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    // Not JSON, such as a proxy's HTML error page. Left undefined, so it is
    // reported below as an ApiError.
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

export function createApiClient(options: ApiClientOptions): ApiClient {
  const client = hc<AppType>(options.baseUrl.replace(/\/+$/, ''), {
    fetch: options.fetch,
    headers: async () => {
      const headers: Record<string, string> = { accept: 'application/json' };
      const token = await options.getToken?.();
      if (token) headers.authorization = `Bearer ${token}`;
      return headers;
    },
  });

  return {
    health: () => parse(client.health.$get(), HealthResponseSchema),
    login: () => parse(client.v1.auth.login.$post({ json: {} }), LoginResponseSchema),
    signup: (body) => parse(client.v1.auth.signup.$post({ json: body }), SignupResponseSchema),
  };
}
