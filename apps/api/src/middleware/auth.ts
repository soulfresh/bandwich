import { defineMiddleware } from 'hono/handler';
import { Pool, type PoolClient } from 'pg';
import { withTransaction } from '../db/transaction.js';

export type Queryable = Pool | PoolClient;

export interface Identity {
  email: string;
  authId: string;
}

export interface AuthEnv {
  Variables: {
    identity: Identity;
    transaction: <T>(callback: (client: PoolClient) => Promise<T>) => Promise<T>;
  };
}

const poolMax = () => {
  const max = Number(process.env.DB_POOL_MAX);
  return max <= 0 || isNaN(max) ? 1 : max;
};

export const initDBConnection = () => {
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: poolMax(),
  });
};

/**
 * Create a middleware to set the authenticated user's identity on transactions so they
 * are always available to logged in routes.
 */
export const createAuthMiddleware = (pool: Pool) => {
  return defineMiddleware<AuthEnv>(async (c, next) => {
    const email = 'foo@example.com';
    const authId = 'replace-with-your-firebase-uid';

    c.set('identity', {
      email,
      authId,
    });

    c.set('transaction', (callback) =>
      withTransaction(pool, async (client) => {
        // Add the email and auth id to the transaction context so they can be
        // used for RSL.
        client.query('SELECT set_config($1, $2, true)', ['auth.id', authId]);

        return callback(client);
      }),
    );

    await next();
  });
};
