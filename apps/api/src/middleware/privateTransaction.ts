import { defineMiddleware } from 'hono/handler';
import type { Pool, PoolClient } from 'pg';
import type { UserEnv } from './requireUser.js';
import { withTransaction } from '../db/transaction.js';

export interface PrivateTransactionEnv {
  Variables: UserEnv['Variables'] & {
    transaction: <T>(callback: (client: PoolClient) => Promise<T>) => Promise<T>;
  };
}

/**
 * Create a middleware that provides a transaction context for private routes.
 * It checks that the user exists and sets the user id in the transaction
 * context for RLS.
 */
export const createPrivateTransactionMiddleware = (pool: Pool) => {
  return defineMiddleware<PrivateTransactionEnv>(async (c, next) => {
    // This will throw a 500 if the requireUser middleware hasn't run yet, which is what we want.
    const userId = c.var.user.id;

    c.set('transaction', (callback) =>
      withTransaction(pool, async (client) => {
        // Add the user id to the transaction context so it can be used for RSL.
        await client.query('SELECT set_config($1, $2, true)', ['auth.user_id', userId]);

        return callback(client);
      }),
    );

    await next();
  });
};
