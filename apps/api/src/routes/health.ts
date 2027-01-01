import { createRoute } from '@hono/zod-openapi';
import { HealthResponseSchema } from '@bandwich/api-schemas';
import { definePublicRoute } from '../define-route.js';

const route = createRoute({
  method: 'get',
  path: '/health',
  responses: {
    200: {
      description: 'Service is up',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
  },
});

export const health = definePublicRoute({
  route,
  handler: (c) => c.json({ status: 'ok' as const }, 200),
});
