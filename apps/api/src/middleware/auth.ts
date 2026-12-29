import { defineMiddleware } from 'hono/handler';
import type { Pool, PoolClient } from 'pg';

export type Queryable = Pool | PoolClient;

export interface Identity {
  email: string;
  authId: string;
}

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
    // TODO Verify the Firebase auth token and extract the user's identity from it.
    const email = 'foo@example.com';
    const authId = 'replace-with-your-firebase-uid';

    // TODO Throw a 401 if the auth token is invalid or missing.

    c.set('identity', {
      email,
      authId,
    });

    await next();
  });
};
