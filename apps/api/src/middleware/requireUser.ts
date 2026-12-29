import { defineMiddleware } from 'hono/handler';
import type { Pool } from 'pg';
import type { Users } from '@bandwich/types';
import { ApiHttpError } from '../errors.js';
import type { AuthEnv } from './auth.js';

export interface UserIdentity {
  id: string;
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
    const authId = c.var.identity.authId;

    const userResult = await pool.query<Pick<Users, 'id'>>(
      'SELECT id FROM users WHERE auth_id = $1',
      [authId],
    );

    const user = userResult.rows.at(0);

    if (!user) {
      // TODO Log why we threw this.
      throw new ApiHttpError(403, 'account_not_found', 'Account not found');
    }

    c.set('user', {
      id: user.id,
    });

    await next();
  });
};
