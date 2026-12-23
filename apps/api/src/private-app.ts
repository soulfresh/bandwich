import { OpenAPIHono } from '@hono/zod-openapi';
import { createAuthMiddleware, type AuthEnv } from './middleware/auth.js';
import type { Pool } from 'pg';

/**
 * @param client - The database connection client
 */
export function createPrivateApp(client: Pool) {
  const app = new OpenAPIHono<AuthEnv>();
  app.use('*', createAuthMiddleware(client));
  return app;
}

export type PrivateApp = ReturnType<typeof createPrivateApp>;
