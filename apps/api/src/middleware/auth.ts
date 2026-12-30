import { defineMiddleware } from 'hono/handler';
import type { Pool, PoolClient } from 'pg';
import { verifyIdToken } from '../firebase.js';
import { ApiHttpError } from '../errors.js';

export type Queryable = Pool | PoolClient;

export type Identity = Awaited<ReturnType<typeof verifyIdToken>>;

export interface AuthEnv {
  Variables: {
    identity: Identity;
  };
}

/**
 * Create a middleware that will verify the Firebase auth token and set the
 * authenticated user's identity on context so it's always available to logged in
 * routes.
 */
export const createAuthMiddleware = () => {
  return defineMiddleware<AuthEnv>(async (c, next) => {
    const auth = c.req.header('authorization');

    if (!auth) {
      throw new ApiHttpError(401, 'auth_header_missing', 'Missing Authorization header.');
    }

    const [scheme, token] = auth.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new ApiHttpError(401, 'bearer_token_missing', 'Missing Bearer token.');
    }

    try {
      const user = await verifyIdToken(token);

      if (!user?.uid) {
        throw new ApiHttpError(401, 'invalid_token', 'Invalid or expired token.');
      }

      c.set('identity', user);
    } catch (e) {
      console.log(`Token verification failed: ${(e as { message?: string }).message || e}`);
      throw new ApiHttpError(401, 'invalid_or_expired_token', 'Invalid or expired token.');
    }

    await next();
  });
};
