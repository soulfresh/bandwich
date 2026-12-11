import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ErrorEnvelope } from '@bandwich/api-client';

export class ApiHttpError extends HTTPException {
  readonly code: string;
  constructor(
    status: 400 | 401 | 403 | 404 | 409 | 415 | 422 | 500 | 501,
    code: string,
    message: string,
  ) {
    super(status, { message });
    this.code = code;
  }
}

export function envelope(code: string, message: string): ErrorEnvelope {
  return { error: { code, message } };
}

export function onError(err: Error, c: Context): Response {
  if (err instanceof ApiHttpError) {
    return c.json(envelope(err.code, err.message), err.status);
  }
  if (err instanceof HTTPException) {
    return c.json(envelope('http_error', err.message), err.status);
  }
  console.error(err);
  return c.json(envelope('internal_error', 'Internal Server Error'), 500);
}
