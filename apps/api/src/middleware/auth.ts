import { defineMiddleware } from 'hono/handler';
import type { Pool, PoolClient } from 'pg';
import { verifyIdToken } from '../firebase.js';
import { ApiHttpError } from '../errors.js';
import { hasUnreadablePayload, isInvalidTokenError } from '../firebase-errors.js';
import { logger } from '../logger.js';

export type Queryable = Pool | PoolClient;

export type Identity = Awaited<ReturnType<typeof verifyIdToken>>;

export interface AuthEnv {
  Variables: {
    identity: Identity;
  };
}

const invalidToken = () =>
  new ApiHttpError(401, 'invalid_or_expired_token', 'Invalid or expired token.');

/**
 * Create a middleware that will verify the Firebase auth token and set the
 * authenticated user's identity on context so it's always available to logged in
 * routes. Responds with a 401 if the token is at fault, and a 503 if it could
 * not be checked.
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

    let user: Identity;
    try {
      user = await verifyIdToken(token);
    } catch (error) {
      if (!isInvalidTokenError(error)) {
        if (hasUnreadablePayload(token)) {
          // The error is the parser's and may quote the payload, so it is not logged.
          logger.info('Token rejected: its payload is not readable');
          throw invalidToken();
        }
        // `onError` logs the cause.
        throw new ApiHttpError(503, 'auth_unavailable', 'Sign-in is temporarily unavailable.', {
          cause: error,
        });
      }
      const { code, message } = error as { code: string; message: string };
      logger.info('Token rejected:', code, message);
      throw invalidToken();
    }

    if (!user?.uid) {
      logger.info('Token rejected: it has no uid');
      throw invalidToken();
    }

    c.set('identity', user);

    await next();
  });
};
