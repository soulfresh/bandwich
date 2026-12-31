import type { Pool } from 'pg';
import { logger } from '../logger.js';
import { requestContext } from '../request-context.js';
import { fakePool, type FakeReply } from '../testing/fake-pool.js';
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
    const logged = jest.spyOn(logger, 'error').mockImplementation(() => {});
    const { pool, client } = fakePool();
    const failure = new Error('Connection terminated unexpectedly');

    const result = await withTransaction(pool, async () => {
      // With no listener, emit() throws. In production pg emits this from a
      // socket event, where nothing can catch it and the process crashes.
      client.emit('error', failure);
      return 'still running';
    });

    // Resolving proves emit() did not throw: a throw would reject instead.
    expect(result).toBe('still running');
    expect(logged.mock.calls).toEqual([['Client error while checked out of pool', failure]]);
  });

  test('logs a connection error with the details of the request using the client', async () => {
    let requestId: string | undefined;
    jest.spyOn(logger, 'error').mockImplementation(() => {
      requestId = requestContext.getStore()?.requestId;
    });
    const { pool, client } = fakePool();
    const details = (id: string) => ({ requestId: id, method: 'GET', path: '/' });

    await requestContext.run(details('user'), () =>
      withTransaction(pool, async () => {
        // A pooled connection's events run as the request that opened it.
        requestContext.run(details('opener'), () => client.emit('error', new Error('lost')));
      }),
    );

    expect(requestId).toBe('user');
  });

  // Clients are reused, so a listener left behind would pile up on each checkout.
  test.each<{ outcome: string; replies: Record<string, FakeReply>; fails: boolean }>([
    { outcome: 'the transaction commits', replies: {}, fails: false },
    { outcome: 'the callback fails', replies: {}, fails: true },
    {
      outcome: 'ROLLBACK fails',
      replies: { ROLLBACK: new Error('connection terminated') },
      fails: true,
    },
  ])('removes its error listener when $outcome', async ({ replies, fails }) => {
    const { pool, client } = fakePool(replies);
    let duringCallback = 0;

    const [settled] = await Promise.allSettled([
      withTransaction(pool, async () => {
        duringCallback = client.listenerCount('error');
        if (fails) throw new Error('callback failed');
      }),
    ]);

    expect(settled.status).toBe(fails ? 'rejected' : 'fulfilled');
    // Without this, never adding a listener would pass too.
    expect(duringCallback).toBe(1);
    expect(client.listenerCount('error')).toBe(0);
  });

  test('rejects without releasing anything when no client can be checked out', async () => {
    const failure = new Error('pool exhausted');
    const pool = { connect: jest.fn(async () => Promise.reject(failure)) } as unknown as Pool;
    await expect(withTransaction(pool, async () => 'never seen')).rejects.toBe(failure);
  });
});
