import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ApiHttpError, onError } from './errors.js';

/** An app whose only route fails with `error`. */
function buildApp(error: Error) {
  const app = new Hono();
  app.onError(onError);
  app.get('/', () => {
    throw error;
  });
  return app;
}

describe('onError', () => {
  test.each([
    { error: new Error('boom'), status: 500, code: 'internal_error' },
    { error: new ApiHttpError(501, 'not_ready', 'Not ready'), status: 501, code: 'not_ready' },
    { error: new ApiHttpError(503, 'down', 'Down'), status: 503, code: 'down' },
    { error: new HTTPException(502, { message: 'Bad' }), status: 502, code: 'http_error' },
    { error: new ApiHttpError(404, 'not_found', 'Not Found'), status: 404, code: 'not_found' },
  ])('responds with $status $code', async ({ error, status, code }) => {
    const res = await buildApp(error).request('/');
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: { code, message: expect.any(String) } });
  });
});
