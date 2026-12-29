import type { UsersId } from '@bandwich/types';
import { Hono } from 'hono';
import { onError } from '../errors.js';
import { fakePool } from '../testing/fake-pool.js';
import {
  createPrivateTransactionMiddleware,
  type PrivateTransactionEnv,
} from './privateTransaction.js';

const SET_USER = 'SELECT set_config($1, $2, true)';

/**
 * An app with the middleware under test and two routes: one that runs a query
 * in a transaction and one that never opens one. `withUser: false` leaves out
 * the requireUser middleware.
 */
function buildApp({ withUser = true } = {}) {
  const db = fakePool();
  const handled = jest.fn();
  const app = new Hono<PrivateTransactionEnv>();
  app.onError(onError);
  if (withUser) {
    app.use('*', async (c, next) => {
      c.set('user', { id: 'user-1' as UsersId });
      await next();
    });
  }
  app.use('*', createPrivateTransactionMiddleware(db.pool));
  app.get('/query', async (c) => {
    const result = await c.var.transaction(async (client) => {
      await client.query('SELECT 1');
      return 'from callback';
    });
    return c.json({ result });
  });
  app.get('/no-query', (c) => {
    handled();
    return c.text('short and stout', 418, { 'x-probe': 'kept' });
  });
  return { app, db, handled };
}

describe('createPrivateTransactionMiddleware', () => {
  it('should throw an error if the `requireUser` middleware has not run yet', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { app, handled } = buildApp({ withUser: false });
    // Rejected even though this route never opens a transaction.
    const res = await app.request('/no-query');
    expect(res.status).toBe(500);
    expect(handled).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('should set a transaction function on the request context that will set the transaction context variables required for database RLS.', async () => {
    const { app, db } = buildApp();
    const res = await app.request('/query');
    expect(await res.json()).toEqual({ result: 'from callback' });
    // The user id is set after BEGIN and before anything the handler runs.
    expect(db.statements).toEqual(['BEGIN', SET_USER, 'SELECT 1', 'COMMIT']);
    expect(db.clientQuery).toHaveBeenCalledWith(SET_USER, ['auth.user_id', 'user-1']);
  });

  it('should not start a transaction or set the transaction context variables before the `transaction` function has been called.', async () => {
    const { app, db } = buildApp();
    await app.request('/no-query');
    expect(db.connect).not.toHaveBeenCalled();
    expect(db.statements).toEqual([]);
  });

  it('should continue to the next middleware after the transaction function has been added to the request context.', async () => {
    const { app, handled } = buildApp();
    const res = await app.request('/no-query');
    expect(res.status).toBe(418);
    expect(res.headers.get('x-probe')).toBe('kept');
    expect(await res.text()).toBe('short and stout');
    expect(handled).toHaveBeenCalledTimes(1);
  });
});
