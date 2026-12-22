import { OpenAPIHono } from '@hono/zod-openapi';
import { authMiddleware, type AuthEnv } from './middleware/auth.js';

export function createPrivateApp() {
  const app = new OpenAPIHono<AuthEnv>();
  app.use('*', authMiddleware);
  return app;
}

export type PrivateApp = ReturnType<typeof createPrivateApp>;
