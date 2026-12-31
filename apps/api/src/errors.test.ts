import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ApiHttpError, onError } from './errors.js';
import { logger } from './logger.js';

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
  let logged: jest.SpyInstance;

  beforeEach(() => {
    logged = jest.spyOn(logger, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each([
    { error: new Error('boom'), status: 500, code: 'internal_error' },
    { error: new ApiHttpError(501, 'not_ready', 'Not ready'), status: 501, code: 'not_ready' },
    { error: new ApiHttpError(503, 'down', 'Down'), status: 503, code: 'down' },
    { error: new HTTPException(502, { message: 'Bad' }), status: 502, code: 'http_error' },
  ])('logs the error behind a $status $code', async ({ error, status, code }) => {
    const res = await buildApp(error).request('/');
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: { code, message: expect.any(String) } });
    expect(logged.mock.calls).toEqual([['Request failed', error]]);
  });

  test('does not log a 4xx, which has only its request line', async () => {
    const res = await buildApp(new ApiHttpError(404, 'not_found', 'Not Found')).request('/');
    expect(res.status).toBe(404);
    expect(logged).not.toHaveBeenCalled();
  });
});
