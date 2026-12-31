import { AsyncLocalStorage } from 'node:async_hooks';
import type { Pool, PoolClient } from 'pg';
import { logger } from '../logger.js';

/**
 * Thrown when COMMIT reports ROLLBACK: a statement inside the callback failed,
 * the callback caught that error and returned normally, and Postgres discarded
 * the whole transaction. The original error is gone by now; look in the
 * callback for a `catch` around a query.
 */
export class TransactionAbortedError extends Error {
  readonly code = 'transaction_aborted';
  constructor() {
    super(
      'Transaction was rolled back at COMMIT: a statement inside it failed and its error was caught',
    );
    this.name = 'TransactionAbortedError';
  }
}

/**
 * Run `callback` inside a transaction on a client checked out from `pool`,
 * and resolve to what the callback returns once COMMIT succeeds.
 *
 * Any failure (BEGIN, the callback, COMMIT, or a COMMIT that rolled back)
 * triggers ROLLBACK and rejects with the original error. If ROLLBACK itself
 * fails, the connection is unusable: the client is destroyed instead of being
 * returned to the pool, and the rejection is an AggregateError holding both
 * errors, original first.
 */
export async function withTransaction<T>(
  pool: Pool,
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();

  // Bound to this request: the event can otherwise carry the details of the
  // request that opened the connection.
  const onError = AsyncLocalStorage.bind((error: Error) => {
    logger.error('Client error while checked out of pool', error);
  });

  // Listen to errors on the client while it's checked out. This ensures we
  // know about connection errors that happen while the client is in use and
  // prevents the process from crashing on error.
  client.on('error', onError);

  // Set when the connection must be destroyed rather than reused.
  let brokenBy: Error | undefined;

  try {
    // Start a transaction around the SQL in the callback.
    await client.query('BEGIN');

    // Run the callback, which may throw or return a rejected promise.
    const result = await callback(client);

    // Try to commit the transaction. If a statement inside the callback failed,
    // Postgres will discard the whole transaction and report ROLLBACK here.
    const commit = await client.query('COMMIT');

    // If we couldn't commit, the transaction was rolled back. The callback may have caught
    // the original error and returned normally, so we can't know what went wrong.
    if (commit.command !== 'COMMIT') throw new TransactionAbortedError();

    // If everything went well, return the callback's result.
    return result;
  } catch (error) {
    try {
      // Also safe when no transaction is open (BEGIN failed, or COMMIT already
      // rolled back): Postgres only emits a warning.
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      brokenBy = rollbackError instanceof Error ? rollbackError : new Error(String(rollbackError));
      throw new AggregateError([error, rollbackError], 'Transaction failed and ROLLBACK failed', {
        cause: rollbackError,
      });
    }
    throw error;
  } finally {
    client.release(brokenBy);
    // Stop listening to errors.
    client.off('error', onError);
  }
}
