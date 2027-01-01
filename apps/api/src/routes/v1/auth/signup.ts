import { createRoute } from '@hono/zod-openapi';
import {
  ErrorEnvelopeSchema,
  SignupRequestSchema,
  SignupResponseSchema,
} from '@bandwich/api-schemas';
import { definePrivateRoute } from '../../../define-route.js';
import { ApiHttpError } from '../../../errors.js';

const route = createRoute({
  method: 'post',
  path: '/auth/signup',
  tags: ['Auth'],
  summary: 'Create a new authenticated user',
  description:
    'Given an authenticated user, add them to our DB using the email and uid from the auth token and the provided details (ex. first name).',
  request: {
    body: { content: { 'application/json': { schema: SignupRequestSchema } }, required: true },
  },
  responses: {
    201: {
      description: 'Created',
      content: { 'application/json': { schema: SignupResponseSchema } },
    },
    400: {
      description: 'Invalid request',
      content: { 'application/json': { schema: ErrorEnvelopeSchema } },
    },
    401: {
      description: 'Invalid token',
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

export const signup = definePrivateRoute({
  route,
  handler: () => {
    throw new ApiHttpError(501, 'not_implemented', 'Not implemented');
  },
});
