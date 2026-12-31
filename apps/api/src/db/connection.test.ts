import type { PoolClient } from 'pg';
import { logger } from '../logger.js';
import { requestContext } from '../request-context.js';
import { withLogs } from '../testing/logs.js';
import { initDBConnection } from './connection.js';

// Replaces the whole env object because replaceProperty throws on a key that is
// not set. Undone by restoreAllMocks.
const setPoolMax = (value: string | undefined) =>
  jest.replaceProperty(process, 'env', { ...process.env, DB_POOL_MAX: value });

// Creating a pool does not connect, so none of these tests need a database.
describe('initDBConnection', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('pool size', () => {
    test('uses DB_POOL_MAX', () => {
      setPoolMax('5');
      expect(initDBConnection().options.max).toBe(5);
    });

    test('defaults to 1 when DB_POOL_MAX is not set', () => {
      setPoolMax(undefined);
      expect(initDBConnection().options.max).toBe(1);
    });

    test.each(['', '0', '-3', 'many'])('falls back to 1 when DB_POOL_MAX is "%s"', (value) => {
      setPoolMax(value);
      expect(initDBConnection().options.max).toBe(1);
    });
  });

  describe('idle connection errors', () => {
    test('logs the error without the client pg-pool attaches to it', async () => {
      const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
      const pool = initDBConnection();
      const client = { connectionParameters: { host: 'db.internal' } } as unknown as PoolClient;
      const error = Object.assign(new Error('Connection terminated unexpectedly'), { client });

      // With no listener, emit() would throw the error, as it would in production.
      await withLogs(() => {
        expect(() => pool.emit('error', error, client)).not.toThrow();
      });

      const line = logged.mock.calls[0]?.join(' ');
      expect(line).toMatch(/Idle database connection failed.*Connection terminated unexpectedly/s);
      expect(line).not.toContain('db.internal');
    });

    test('logs no request details, because the connection may have been opened by another request', () => {
      const pool = initDBConnection();
      let details: unknown = 'not logged';
      jest.spyOn(logger, 'error').mockImplementation(() => {
        details = requestContext.getStore();
      });

      requestContext.run({ requestId: 'opener', method: 'GET', path: '/' }, () => {
        pool.emit('error', new Error('Connection terminated unexpectedly'), {} as PoolClient);
      });

      expect(details).toBeUndefined();
    });
  });
});
