import { swaggerUI } from '@hono/swagger-ui';
import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { envelope, onError } from './errors.js';
import { registerHealth } from './routes/health.js';
import { createPrivateApp } from './private-app.js';
import { registerAuthSession } from './routes/v1/index.js';
import type { Pool } from 'pg';

export function createApp(connection: Pool): OpenAPIHono {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        const first = result.error.issues[0];
        const detail = first
          ? `${first.path.join('.') || 'body'}: ${first.message}`
          : 'Invalid request';
        return c.json(envelope('bad_request', detail), 400);
      }
      return undefined;
    },
  });

  const origins = (process.env['CORS_ORIGINS'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use('*', cors({ origin: origins.length ? origins : '*' }));

  const privateApp = createPrivateApp(connection);
  registerAuthSession(privateApp);
  app.route('/v1', privateApp);

  app.onError(onError);
  app.notFound((c) => c.json(envelope('not_found', 'Not Found'), 404));

  registerHealth(app);

  app.doc('/openapi.json', { openapi: '3.0.0', info: { title: 'Bandwich API', version: '0.0.0' } });
  // Browsable docs for the document above.
  app.get('/docs', swaggerUI({ url: '/openapi.json' }));
  return app;
}
