import { OpenAPIHono } from '@hono/zod-openapi';
import { Pool } from 'pg';
import { createPrivateApp } from './private-app.js';

/**
 * Mount a private app at /v1 the way createApp() does, with one probe route
 * on each side that reports the identity its handler sees. Public routes are
 * registered after the mount on purpose: that is the order in which a
 * middleware scoped too widely would leak onto them.
 */
function buildApp() {
  const root = new OpenAPIHono();
  // Never queried here, so it never opens a connection.
  const privateApp = createPrivateApp(new Pool());
  privateApp.get('/probe', (c) => c.json({ identity: c.var.identity }));
  root.route('/v1', privateApp);
  root.get('/public-probe', (c) => c.json({ identity: c.get('identity' as never) ?? null }));
  return root;
}

describe('createPrivateApp', () => {
  test('handlers on the private app receive the caller identity', async () => {
    const res = await buildApp().request('/v1/probe');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      identity: { authId: expect.any(String), email: expect.any(String) },
    });
  });

  test('the auth middleware does not run for routes outside the private app', async () => {
    const res = await buildApp().request('/public-probe');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ identity: null });
  });
});
