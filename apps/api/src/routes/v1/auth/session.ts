import { createRoute } from '@hono/zod-openapi';
import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
} from '@bandwich/api-client';
import type { PrivateApp } from '../../../private-app.js';

const route = createRoute({
  method: 'post',
  path: '/auth/session',
  request: {
    body: { content: { 'application/json': { schema: AuthSessionRequestSchema } }, required: true },
  },
  responses: {
    200: {
      description: 'Verified caller identity',
      content: { 'application/json': { schema: AuthSessionResponseSchema } },
    },
    400: {
      description: 'Malformed body',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    401: {
      description: 'Invalid token',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    501: {
      description: 'Not implemented yet',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
  },
});

export function registerAuthSession(app: PrivateApp): void {
  // TODO get the types around this correct
  app.openapi(route, async (c) => {
    const transact = c.var.transaction;

    const status = await transact(async (_client) => {
      // TODO make SQL query here
      return 'new' as const;
    });
    // console.log('auth middleware worked?', c.var.identity);
    // Scaffold: token verification is wired in src/firebase.ts but not called yet.
    // throw new ApiHttpError(501, 'not_implemented', 'Session creation is not implemented yet');
    return c.json({ status }, 200);
  });
}
