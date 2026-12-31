import { OpenAPIHono } from '@hono/zod-openapi';
import { Pool } from 'pg';
import { createApp } from '../app.js';
import { requestContext } from '../request-context.js';
import { requestId } from 'hono/request-id';
import { createRequestLoggingMiddleware } from './requestLogging.js';

// Never queried here, so it never opens a connection.
const pool = new Pool();

describe('request details', () => {
  /** An app that waits, then reports the request ID that logging would use. */
  function buildApp() {
    const app = new OpenAPIHono();
    app.use(requestId());
    app.use(createRequestLoggingMiddleware());
    app.get('/wait/:ms', async (c) => {
      await new Promise((resolve) => setTimeout(resolve, Number(c.req.param('ms'))));
      return c.json({ seen: requestContext.getStore()?.requestId });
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
});

test('the web app may read the request ID header', async () => {
  const res = await createApp(pool).request('/health', { headers: { origin: 'http://localhost' } });
  expect(res.headers.get('Access-Control-Expose-Headers')).toBe('X-Request-Id');
});
