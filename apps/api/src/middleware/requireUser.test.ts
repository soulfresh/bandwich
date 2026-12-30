import { getUserIdForAuthId } from '@bandwich/db';
import type { UsersId } from '@bandwich/types';
import { authTokenFactory } from '@bandwich/fixtures';
import { Hono } from 'hono';
import { onError } from '../errors.js';
import { fakePool } from '../testing/fake-pool.js';
import type { AuthEnv } from './auth.js';
import { createRequireUserMiddleware, type UserEnv } from './requireUser.js';

jest.mock('@bandwich/db');
const findUserId = jest.mocked(getUserIdForAuthId);

const USER_ID = 'user-1' as UsersId;
const identity: AuthEnv['Variables']['identity'] = authTokenFactory.build({
  email: 'a@example.com',
  uid: 'auth-1',
});

/**
 * An app with the middleware under test and one route that reports the user it
 * left on the context. `userId` is what the lookup resolves to; null means no
 * account. `withIdentity: false` leaves out the auth middleware.
 */
function buildApp({
  userId = USER_ID,
  withIdentity = true,
}: { userId?: UsersId | null; withIdentity?: boolean } = {}) {
  findUserId.mockResolvedValue(userId);
  const { pool } = fakePool();

  const handled = jest.fn();

  const app = new Hono<UserEnv>();
  app.onError(onError);

  if (withIdentity) {
    app.use('*', async (c, next) => {
      c.set('identity', identity);
      await next();
    });
  }

  app.use('*', createRequireUserMiddleware(pool));

  app.get('/', (c) => {
    handled();
    return c.json({ user: c.var.user }, 200, { 'x-probe': 'kept' });
  });

  return { app, pool, handled };
}

describe('createRequireUserMiddleware', () => {
  it('should throw an error if the `auth` middleware has not run yet', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { app, handled } = buildApp({ withIdentity: false });
    const res = await app.request('/');
    expect(res.status).toBe(500);
    expect(handled).not.toHaveBeenCalled();
    expect(findUserId).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('should throw a 403 if the user is not found in the database.', async () => {
    const { app, handled } = buildApp({ userId: null });
    const res = await app.request('/');
    expect(res.status).toBe(403);
    // The app branches on this code to send the caller to signup.
    expect(await res.json()).toEqual({
      error: { code: 'account_not_found', message: expect.any(String) },
    });
    expect(handled).not.toHaveBeenCalled();
  });

  it('should set the user id on the request context.', async () => {
    const { app, pool } = buildApp();

    const res = await app.request('/');

    expect(await res.json()).toEqual({ user: { id: USER_ID } });
    // Looked up by auth_id alone: an email that differs must not lock anyone out.
    expect(findUserId).toHaveBeenCalledWith(pool, identity.uid);
  });

  it('should continue to the next middleware if the user is found.', async () => {
    const { app, handled } = buildApp();
    const res = await app.request('/');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-probe')).toBe('kept');
    expect(handled).toHaveBeenCalledTimes(1);
  });
});
