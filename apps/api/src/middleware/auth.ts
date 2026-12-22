import { defineMiddleware } from 'hono/handler';

export interface Identity {
  email: string;
  authId: string;
}

export interface AuthEnv {
  Variables: { identity: Identity };
}

/**
 * A middleware to set the authenticated user's identity on transactions so they
 * are always available to logged in routes.
 */
export const authMiddleware = defineMiddleware<AuthEnv>(async (c, next) => {
  const email = 'foo@example.com';
  const authId = 'replace-with-your-firebase-uid';

  c.set('identity', {
    email,
    authId,
  });

  await next();
});
