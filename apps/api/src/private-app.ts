import { OpenAPIHono } from '@hono/zod-openapi';
import { createAuthMiddleware, type AuthEnv } from './middleware/auth.js';
import type { Pool } from 'pg';

/**
 * Creates a new OpenAPIHono app that requires the user to be authenticated. It
 * uses the `createAuthMiddleware` to ensure that the user is authenticated and
 * sets the user authenticated identity in the context.
 *
 * @param client - The database connection client
 */
export function createPrivateApp(_client: Pool) {
  const app = new OpenAPIHono<AuthEnv>();
  app.use('*', createAuthMiddleware());
  return app;
}

export type PrivateApp = ReturnType<typeof createPrivateApp>;
