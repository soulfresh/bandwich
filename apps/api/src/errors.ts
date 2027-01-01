import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ErrorEnvelope } from '@bandwich/api-schemas';
import { logger } from './logger.js';

export class ApiHttpError extends HTTPException {
  readonly code: string;
  constructor(
    status: 400 | 401 | 403 | 404 | 409 | 415 | 422 | 500 | 501 | 503,
    code: string,
    message: string,
    options: { cause?: unknown } = {},
  ) {
    super(status, { message, ...options });
    this.code = code;
  }
}

export function envelope(code: string, message: string): ErrorEnvelope {
  return { error: { code, message } };
}

/** Send an error envelope, and leave its code on the context for the request log. */
export function errorResponse(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  message: string,
) {
  c.set('errorCode', code);
  return c.json(envelope(code, message), status);
}

export function onError(err: Error, c: Context): Response {
  const status = err instanceof HTTPException ? err.status : 500;
  // A 4xx is the caller's mistake, and the request log already has its code.
  if (status >= 500) logger.error('Request failed', err);

  if (err instanceof ApiHttpError) {
    return errorResponse(c, err.status, err.code, err.message);
  }
  if (err instanceof HTTPException) {
    return errorResponse(c, err.status, 'http_error', err.message);
  }
  return errorResponse(c, 500, 'internal_error', 'Internal Server Error');
}
