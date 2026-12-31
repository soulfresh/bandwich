import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Pool } from 'pg';
import { definePrivateRoute, definePublicRoute, defineUserRoute, mount } from './define-route.js';
import { createPrivateApp } from './private-app.js';
import { createUserApp } from './user-app.js';

jest.mock('./firebase.js');

const responses = {
  200: {
    description: 'ok',
    content: { 'application/json': { schema: z.object({ name: z.string() }) } },
  },
};

const first = definePublicRoute({
  route: createRoute({ method: 'get', path: '/first', responses }),
  handler: (c) => c.json({ name: 'first' }, 200),
});
const second = definePublicRoute({
  route: createRoute({ method: 'get', path: '/second', responses }),
  handler: (c) => c.json({ name: 'second' }, 200),
});
const privateRoute = definePrivateRoute({
  route: createRoute({ method: 'get', path: '/private', responses }),
  handler: (c) => c.json({ name: c.var.identity.uid }, 200),
});
const userRoute = defineUserRoute({
  route: createRoute({ method: 'get', path: '/user', responses }),
  handler: (c) => c.json({ name: c.var.user.id }, 200),
});

describe('mount', () => {
  test('serves every route in the list', async () => {
    const app = mount(new OpenAPIHono(), [first, second]);
    expect(await (await app.request('/first')).json()).toEqual({ name: 'first' });
    expect(await (await app.request('/second')).json()).toEqual({ name: 'second' });
  });

  test('documents every route in the list', () => {
    const app = mount(new OpenAPIHono(), [first, second]);
    const doc = app.getOpenAPIDocument({ openapi: '3.0.0', info: { title: 't', version: '0' } });
    expect(Object.keys(doc.paths)).toEqual(['/first', '/second']);
  });
});

/**
 * Never called: `typecheck` is the test. It fails if one of the lines marked
 * `@ts-expect-error` starts to compile, which would let a route be served
 * without the checks it relies on.
 */
export function routesOnlyMountWhereTheirChecksRun(pool: Pool) {
  mount(createUserApp(pool), [userRoute]);
  mount(createPrivateApp(pool), [privateRoute]);

  // @ts-expect-error a user route on the private app
  mount(createPrivateApp(pool), [userRoute]);
  // @ts-expect-error a user route on the public app
  mount(new OpenAPIHono(), [userRoute]);
  // @ts-expect-error a private route on the public app
  mount(new OpenAPIHono(), [privateRoute]);

  definePrivateRoute({
    route: createRoute({ method: 'get', path: '/x', responses }),
    // @ts-expect-error a private route has no user
    handler: (c) => c.json({ name: c.var.user.id }, 200),
  });
}
