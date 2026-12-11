import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { HealthResponseSchema } from '@bandwich/api-client';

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

export function registerHealth(app: OpenAPIHono): void {
  app.openapi(route, (c) => c.json({ status: 'ok' as const }, 200));
}
