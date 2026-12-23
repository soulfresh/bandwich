import { Hono } from 'hono';
import { Pool } from 'pg';
import { createAuthMiddleware, type AuthEnv } from './auth.js';

/** An app whose only route reports the identity the middleware left on the context. */
function buildApp() {
  const app = new Hono<AuthEnv>();
  // Never queried here, so it never opens a connection.
  app.use('*', createAuthMiddleware(new Pool()));
  app.get('/', (c) => c.json({ identity: c.var.identity }));
  app.get('/teapot', (c) => c.text('short and stout', 418, { 'x-probe': 'kept' }));
  return app;
}

describe('createAuthMiddleware', () => {
  test('sets the user identity on the context before the handler runs', async () => {
    const res = await buildApp().request('/');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      identity: { authId: expect.any(String), email: expect.any(String) },
    });
  });

  test('passes the handler response through unchanged', async () => {
    const res = await buildApp().request('/teapot');
    expect(res.status).toBe(418);
    expect(res.headers.get('x-probe')).toBe('kept');
    expect(await res.text()).toBe('short and stout');
  });
});
