import { defineMiddleware } from 'hono/handler';
import type { Pool } from 'pg';
import { getUserIdForAuthId } from '@bandwich/db';
import type { UsersId } from '@bandwich/types';
import { ApiHttpError } from '../errors.js';
import { logger } from '../logger.js';
import type { AuthEnv } from './auth.js';

export interface UserIdentity {
  id: UsersId;
}

export interface UserEnv {
  Variables: AuthEnv['Variables'] & {
    user: UserIdentity;
  };
}

/**
 * Create a middleware that will set the authenticated user's identity on
 * context so it's always available to logged in routes. Throws a 403 if the
 * user is not found.
 */
export const createRequireUserMiddleware = (pool: Pool) => {
  return defineMiddleware<UserEnv>(async (c, next) => {
    // This will throw a 500 if the auth middleware hasn't run yet, which is what we want.
    const authId = c.var.identity.uid;

    const id = await getUserIdForAuthId(pool, authId);

    if (id === null) {
      logger.info('No user in the database with authId', authId);
      throw new ApiHttpError(403, 'account_not_found', 'Account not found');
    }

    c.set('user', { id });

    await next();
  });
};
