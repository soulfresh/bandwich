import { Hono } from 'hono';
import { onError } from '../errors.js';
import { fakePool } from '../testing/fake-pool.js';
import type { AuthEnv } from './auth.js';
import { createRequireUserMiddleware, type UserEnv } from './requireUser.js';

const FIND_USER = 'SELECT id FROM users WHERE auth_id = $1';
const identity: AuthEnv['Variables']['identity'] = { authId: 'auth-1', email: 'a@example.com' };

/**
 * An app with the middleware under test and one route that reports the user it
 * left on the context. `withIdentity: false` leaves out the auth middleware.
 */
function buildApp({ rows = [] as { id: string }[], withIdentity = true } = {}) {
  const db = fakePool({ [FIND_USER]: { command: 'SELECT', rows } });
  const handled = jest.fn();
  const app = new Hono<UserEnv>();
  app.onError(onError);
  if (withIdentity) {
    app.use('*', async (c, next) => {
      c.set('identity', identity);
      await next();
    });
  }
  app.use('*', createRequireUserMiddleware(db.pool));
  app.get('/', (c) => {
    handled();
    return c.json({ user: c.var.user }, 200, { 'x-probe': 'kept' });
  });
  return { app, db, handled };
}

describe('createRequireUserMiddleware', () => {
  it('should throw an error if the `auth` middleware has not run yet', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { app, db, handled } = buildApp({ rows: [{ id: 'user-1' }], withIdentity: false });
    const res = await app.request('/');
    expect(res.status).toBe(500);
    expect(handled).not.toHaveBeenCalled();
    expect(db.poolQuery).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('should throw a 403 if the user is not found in the database.', async () => {
    const { app, handled } = buildApp({ rows: [] });
    const res = await app.request('/');
    expect(res.status).toBe(403);
    // The app branches on this code to send the caller to signup.
    expect(await res.json()).toEqual({
      error: { code: 'account_not_found', message: expect.any(String) },
    });
    expect(handled).not.toHaveBeenCalled();
  });

  it('should set the user id on the request context.', async () => {
    const { app, db } = buildApp({ rows: [{ id: 'user-1' }] });
    const res = await app.request('/');
    expect(await res.json()).toEqual({ user: { id: 'user-1' } });
    // Looked up by auth_id alone: an email that differs must not lock anyone out.
    expect(db.poolQuery).toHaveBeenCalledWith(FIND_USER, [identity.authId]);
  });

  it('should continue to the next middleware if the user is found.', async () => {
    const { app, handled } = buildApp({ rows: [{ id: 'user-1' }] });
    const res = await app.request('/');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-probe')).toBe('kept');
    expect(handled).toHaveBeenCalledTimes(1);
  });
});
