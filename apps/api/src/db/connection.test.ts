import type { PoolClient } from 'pg';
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

  test('survives an idle connection error', () => {
    const pool = initDBConnection();
    const error = new Error('Connection terminated unexpectedly');
    // With no listener, emit() would throw the error, as it would in production.
    expect(() => pool.emit('error', error, {} as PoolClient)).not.toThrow();
  });
});
