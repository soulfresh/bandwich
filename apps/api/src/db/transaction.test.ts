import type { Pool } from 'pg';
import { fakePool } from '../testing/fake-pool.js';
import { TransactionAbortedError, withTransaction } from './transaction.js';

describe('withTransaction', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('commits and resolves to the callback result', async () => {
    const { pool, statements, release } = fakePool();
    const result = await withTransaction(pool, async (client) => {
      await client.query('SELECT 1');
      return 'done';
    });
    expect(result).toBe('done');
    expect(statements).toEqual(['BEGIN', 'SELECT 1', 'COMMIT']);
    expect(release).toHaveBeenCalledWith(undefined);
  });

  test('passes the checked-out client to the callback', async () => {
    const { pool, client } = fakePool();
    await withTransaction(pool, async (received) => expect(received).toBe(client));
  });

  test('rolls back and rethrows the callback error, returning a healthy client to the pool', async () => {
    const { pool, statements, release } = fakePool();
    const failure = new Error('callback failed');
    await expect(
      withTransaction(pool, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(statements).toEqual(['BEGIN', 'ROLLBACK']);
    expect(release).toHaveBeenCalledWith(undefined);
  });

  test('rejects with TransactionAbortedError when COMMIT reports ROLLBACK', async () => {
    const { pool, release } = fakePool({ COMMIT: { command: 'ROLLBACK' } });
    await expect(withTransaction(pool, async () => 'never seen')).rejects.toBeInstanceOf(
      TransactionAbortedError,
    );
    expect(release).toHaveBeenCalledWith(undefined);
  });

  test('does not run the callback when BEGIN fails', async () => {
    const failure = new Error('begin failed');
    const { pool, release } = fakePool({ BEGIN: failure });
    const callback = jest.fn(async () => 'never seen');
    await expect(withTransaction(pool, callback)).rejects.toBe(failure);
    expect(callback).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledWith(undefined);
  });

  test('rolls back and rethrows when COMMIT fails', async () => {
    const failure = new Error('commit failed');
    const { pool, statements } = fakePool({ COMMIT: failure });
    await expect(withTransaction(pool, async () => 'never seen')).rejects.toBe(failure);
    expect(statements).toEqual(['BEGIN', 'COMMIT', 'ROLLBACK']);
  });

  test('destroys the client and keeps both errors when ROLLBACK fails', async () => {
    const rollbackFailure = new Error('connection terminated');
    const { pool, release } = fakePool({ ROLLBACK: rollbackFailure });
    const failure = new Error('callback failed');

    const rejection = withTransaction(pool, async () => {
      throw failure;
    });

    await expect(rejection).rejects.toBeInstanceOf(AggregateError);
    await expect(rejection).rejects.toMatchObject({ errors: [failure, rollbackFailure] });
    expect(release).toHaveBeenCalledWith(rollbackFailure);
  });

  test('survives a connection error while the client is checked out', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { pool, client } = fakePool();

    const result = await withTransaction(pool, async () => {
      // With no listener, emit() throws. In production pg emits this from a
      // socket event, where nothing can catch it and the process crashes.
      client.emit('error', new Error('Connection terminated unexpectedly'));
      return 'still running';
    });

    // Resolving proves emit() did not throw: a throw would reject instead.
    expect(result).toBe('still running');
    expect(logged.mock.calls).toEqual([
      ['Client error while checked out of pool: Connection terminated unexpectedly'],
    ]);
  });

  test('rejects without releasing anything when no client can be checked out', async () => {
    const failure = new Error('pool exhausted');
    const pool = { connect: jest.fn(async () => Promise.reject(failure)) } as unknown as Pool;
    await expect(withTransaction(pool, async () => 'never seen')).rejects.toBe(failure);
  });
});
