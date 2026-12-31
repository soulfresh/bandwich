import { createRoute } from '@hono/zod-openapi';
import { defineUserRoute } from '../../../define-route.js';
import {
  ErrorEnvelopeSchema,
  LoginRequestSchema,
  LoginResponseSchema,
} from '@bandwich/api-schemas';

const route = createRoute({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Login a user.',
  description: "Given a Firebase auth token, retrieve the user's ID in our system.",
  request: {
    body: { content: { 'application/json': { schema: LoginRequestSchema } }, required: true },
  },
  responses: {
    200: {
      description: 'Verified caller identity',
      content: { 'application/json': { schema: LoginResponseSchema } },
    },
    401: {
      description: 'Invalid token',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    403: {
      description: 'User not found',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    500: {
      description: 'Internal server error',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    503: {
      description: 'The token could not be checked; try again later',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
  },
});

export const login = defineUserRoute({
  route,
  handler: async (c) => {
    // This will throw a 500 if the requireUser middleware hasn't run yet, which
    // is what we want.
    const userId = c.var.user.id;

    return c.json({ userId: userId }, 200);
  },
});
