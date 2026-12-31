import { OpenAPIHono } from '@hono/zod-openapi';
import { Pool } from 'pg';
import { createApp } from '../app.js';
import { ApiHttpError, onError } from '../errors.js';
import { logger } from '../logger.js';
import { requestContext } from '../request-context.js';
import { requestId } from 'hono/request-id';
import { createRequestLoggingMiddleware } from './requestLogging.js';

// Never queried here, so it never opens a connection.
const pool = new Pool();

let info: jest.SpyInstance;
let debug: jest.SpyInstance;

/** The values of the only line logged by `spy`, as text. */
const onlyLine = (spy: jest.SpyInstance) => {
  expect(spy).toHaveBeenCalledTimes(1);
  return (spy.mock.calls[0] as unknown[]).join(' ');
};

beforeEach(() => {
  info = jest.spyOn(logger, 'info').mockImplementation(() => {});
  debug = jest.spyOn(logger, 'debug').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('the request line', () => {
  test('has the method, path, status and duration, but not the query string', async () => {
    await createApp(pool).request('/openapi.json?token=hunter2');
    expect(onlyLine(info)).toMatch(/^GET \/openapi\.json 200 \d+ms$/);
  });

  test.each([
    { name: 'an unknown path', path: '/nope', line: /^GET \/nope 404 not_found \d+ms$/ },
    {
      name: 'a missing token',
      path: '/v1/auth/login',
      line: /^GET \/v1\/auth\/login 401 auth_header_missing \d+ms$/,
    },
  ])('has the error code for $name', async ({ path, line }) => {
    await createApp(pool).request(path);
    expect(onlyLine(info)).toMatch(line);
  });

  test('is a debug line for health checks and CORS preflights', async () => {
    const app = createApp(pool);
    await app.request('/health');
    await app.request('/v1/auth/login', { method: 'OPTIONS' });
    expect(debug).toHaveBeenCalledTimes(2);
    expect(info).not.toHaveBeenCalled();
  });
});

describe('request details', () => {
  /** An app that waits, then reports or fails with the request ID that logging would use. */
  function buildApp() {
    const app = new OpenAPIHono();
    app.use(requestId());
    app.use(createRequestLoggingMiddleware());
    app.onError(onError);
    app.get('/wait/:ms', async (c) => {
      await new Promise((resolve) => setTimeout(resolve, Number(c.req.param('ms'))));
      return c.json({ seen: requestContext.getStore()?.requestId });
    });
    app.get('/fail', () => {
      throw new ApiHttpError(500, 'broken', 'Broken');
    });
    return app;
  }

  test('stay separate for requests that overlap', async () => {
    const app = buildApp();
    const responses = await Promise.all(
      [30, 10, 20].map((ms) =>
        app.request(`/wait/${ms}`, { headers: { 'X-Request-Id': `request-${ms}` } }),
      ),
    );
    const seen = await Promise.all(responses.map((res) => res.json()));
    expect(seen).toEqual([{ seen: 'request-30' }, { seen: 'request-10' }, { seen: 'request-20' }]);
  });

  test('are there when the error handler logs, and match the response header', async () => {
    let logged: string | undefined;
    jest.spyOn(logger, 'error').mockImplementation(() => {
      logged = requestContext.getStore()?.requestId;
    });

    const res = await buildApp().request('/fail');

    expect(res.status).toBe(500);
    expect(logged).toEqual(expect.any(String));
    expect(res.headers.get('X-Request-Id')).toBe(logged);
  });
});

test('the web app may read the request ID header', async () => {
  const res = await createApp(pool).request('/health', { headers: { origin: 'http://localhost' } });
  expect(res.headers.get('Access-Control-Expose-Headers')).toBe('X-Request-Id');
});
