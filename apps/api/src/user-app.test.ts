import { OpenAPIHono } from '@hono/zod-openapi';
import { onError } from './errors.js';
import { createPrivateApp } from './private-app.js';
import { authHeaders } from './testing/auth.js';
import { fakePool } from './testing/fake-pool.js';
import { createUserApp } from './user-app.js';

jest.mock('./firebase.js');

const FIND_USER = 'SELECT id FROM users WHERE auth_id = $1';
const SET_USER = 'SELECT set_config($1, $2, true)';

/**
 * Nest a user app in a private app the way createApp() does, with one route
 * that reports the user and one that runs a query in a transaction.
 */
function buildApp(rows: { id: string }[]) {
  const db = fakePool({ [FIND_USER]: { command: 'SELECT', rows } });
  const handled = jest.fn();

  const root = new OpenAPIHono();
  root.onError(onError);

  const privateApp = createPrivateApp(db.pool);
  const userApp = createUserApp(db.pool);

  userApp.get('/user', (c) => {
    handled();
    return c.json({ user: c.var.user });
  });

  userApp.get('/query', async (c) => {
    const result = await c.var.transaction(async (client) => {
      await client.query('SELECT 1');
      return 'from callback';
    });
    return c.json({ result });
  });

  privateApp.route('/', userApp);
  root.route('/v1', privateApp);

  return { app: root, db, handled };
}

describe('createUserApp', () => {
  it('should provide the user id to the hono context.', async () => {
    const { app } = buildApp([{ id: 'user-1' }]);
    const res = await app.request('/v1/user', { headers: authHeaders() });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { id: 'user-1' } });
  });

  it('should throw a 403 if the user is not found in the database.', async () => {
    const { app, handled } = buildApp([]);
    const res = await app.request('/v1/user', { headers: authHeaders() });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: 'account_not_found', message: expect.any(String) },
    });
    expect(handled).not.toHaveBeenCalled();
  });

  it('should allow routes to use the `transaction` function to run queries in a transaction with the user id set in the transaction context.', async () => {
    const { app, db } = buildApp([{ id: 'user-1' }]);
    const res = await app.request('/v1/query', {
      headers: authHeaders(),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: 'from callback' });
    // The user lookup runs on its own, before the transaction opens.
    expect(db.statements).toEqual([FIND_USER, 'BEGIN', SET_USER, 'SELECT 1', 'COMMIT']);
    expect(db.clientQuery).toHaveBeenCalledWith(SET_USER, ['auth.user_id', 'user-1']);
  });
});
