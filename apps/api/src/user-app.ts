import { OpenAPIHono } from '@hono/zod-openapi';
import { createRequireUserMiddleware } from './middleware/requireUser.js';
import type { Pool } from 'pg';
import {
  createPrivateTransactionMiddleware,
  type PrivateTransactionEnv,
} from './middleware/privateTransaction.js';

/**
 * Creates a new OpenAPIHono app that requires the user to be authenticated. It
 * uses the `createRequireUserMiddleware` to ensure that the user is
 * authenticated and sets the user definition in the context.
 *
 * @param client - The database connection client
 */
export function createUserApp(client: Pool) {
  const app = new OpenAPIHono<PrivateTransactionEnv>();
  // Require that the user is authenticated and exists in our database before
  // allowing access to any routes in this app.
  app.use('*', createRequireUserMiddleware(client));
  // Provide a `transaction` function in the context that will run a callback in a
  // transaction with the user id set in the transaction context for RLS.
  app.use('*', createPrivateTransactionMiddleware(client));
  return app;
}

export type UserApp = ReturnType<typeof createUserApp>;
