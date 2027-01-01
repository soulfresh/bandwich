import { swaggerUI } from '@hono/swagger-ui';
import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import { errorResponse, onError } from './errors.js';
import { createRequestLoggingMiddleware } from './middleware/requestLogging.js';
import { mount } from './define-route.js';
import { health } from './routes/health.js';
import { createPrivateApp } from './private-app.js';
import type { Pool } from 'pg';
import { createUserApp } from './user-app.js';
import { privateRoutes, userRoutes } from './routes/v1/index.js';

export function createApp(connection: Pool) {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        const first = result.error.issues[0];
        const detail = first
          ? `${first.path.join('.') || 'body'}: ${first.message}`
          : 'Invalid request';
        return errorResponse(c, 400, 'bad_request', detail);
      }
      return undefined;
    },
  });

  // First, so that everything after them is logged with the request's details.
  app.use(requestId());
  app.use(createRequestLoggingMiddleware());

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use('*', cors({ origin: origins.length ? origins : '*', exposeHeaders: ['X-Request-Id'] }));

  // The User app requires that the user authenticated AND exists in our
  // database already.
  const userApp = mount(createUserApp(connection), userRoutes);

  // The Private app requires the user to be authenticated with Firebase but
  // does not require that the user exists in our database.
  const privateApp = mount(createPrivateApp(connection), privateRoutes).route('/', userApp);

  // The same app as `app`, with a type that includes the routes.
  const appWithRoutes = mount(app, [health]).route('/v1', privateApp);

  app.onError(onError);
  app.notFound((c) => errorResponse(c, 404, 'not_found', 'Not Found'));

  app.doc('/openapi.json', { openapi: '3.0.0', info: { title: 'Bandwich API', version: '0.0.0' } });
  // Browsable docs for the document above.
  app.get('/docs', swaggerUI({ url: '/openapi.json' }));
  return appWithRoutes;
}
