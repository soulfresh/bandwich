import type { OpenAPIHono, OpenAPIRoute, RouteConfig } from '@hono/zod-openapi';
import type { Context, Env, Schema } from 'hono';
import type { AuthEnv } from './middleware/auth.js';
import type { PrivateTransactionEnv } from './middleware/privateTransaction.js';

/** Define a route that anyone can call. */
export const definePublicRoute = <R extends RouteConfig>(route: OpenAPIRoute<R, Env>) => route;

/** Define a route that needs a valid token. The handler gets `c.var.identity`. */
export const definePrivateRoute = <R extends RouteConfig>(route: OpenAPIRoute<R, AuthEnv>) => route;

/**
 * Define a route that needs a valid token and a user in our database. The
 * handler also gets `c.var.user` and `c.var.transaction`.
 */
export const defineUserRoute = <R extends RouteConfig>(
  route: OpenAPIRoute<R, PrivateTransactionEnv>,
) => route;

/** A route whose handler needs nothing from the context beyond what `E` has. */
interface MountableRoute<E extends Env> {
  route: RouteConfig;
  // The path and input types differ per route; only the context is checked here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (c: Context<E, any, any>, next: any) => any;
}

/**
 * Add a list of routes to an app. Use the app it returns: its type includes the
 * routes, which is where the API client gets them from.
 *
 * Use this rather than `app.openapiRoutes()`, which accepts any handler. Here,
 * a route that needs a user does not compile on an app that does not check for
 * one. Declare lists `as const`, or their routes are lost from the type.
 */
export function mount<
  E extends Env,
  S extends Schema,
  const Routes extends readonly MountableRoute<E>[],
>(app: OpenAPIHono<E, S>, routes: Routes) {
  return app.openapiRoutes(routes);
}
