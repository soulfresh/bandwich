import { cyan, green, red, yellow } from '@bandwich/logger';
import { defineMiddleware } from 'hono/handler';
import type { RequestIdVariables } from 'hono/request-id';
import { logger } from '../logger.js';
import { requestContext } from '../request-context.js';

export interface RequestLoggingEnv {
  Variables: RequestIdVariables & {
    /** Set by `errorResponse()`. */
    errorCode?: string;
  };
}

function colorStatus(status: number) {
  if (status >= 500) return red(status);
  if (status >= 400) return yellow(status);
  if (status >= 300) return cyan(status);
  return green(status);
}

/**
 * Create a middleware that adds the request's details to every line logged
 * while handling it, and logs one line when it finishes. Register it straight
 * after Hono's `requestId()`, before anything that might log.
 */
export const createRequestLoggingMiddleware = () => {
  return defineMiddleware<RequestLoggingEnv>(async (c, next) => {
    // `path` never includes the query string, which could hold private values.
    const { method, path } = c.req;

    await requestContext.run({ requestId: c.var.requestId, method, path }, async () => {
      const start = performance.now();
      await next();
      const duration = Math.round(performance.now() - start);
      const speedColor = duration > 200 ? red : duration > 50 ? yellow : green;

      // Uptime checks and CORS preflights would drown out everything else.
      const level = path === '/health' || method === 'OPTIONS' ? 'debug' : 'info';
      const code = c.var.errorCode ? [c.var.errorCode] : [];
      logger[level](method, path, colorStatus(c.res.status), ...code, speedColor(`${duration}ms`));
    });
  });
};
