import { EventEmitter } from 'node:events';
import type { Pool, PoolClient } from 'pg';

/** A canned answer for one SQL statement: a result with a command tag, or an error to throw. */
export type FakeReply = { command: string; rows?: unknown[] } | Error;

/**
 * A pg Pool stand-in for unit tests that need no database. Statements run
 * directly on the pool or on its single client are recorded in `statements`
 * and answered from `replies` by exact SQL text. Anything without a reply
 * succeeds with the statement as its command tag and no rows, which is what
 * Postgres returns for BEGIN, COMMIT and ROLLBACK.
 *
 * `poolQuery` and `clientQuery` are the mocks behind `pool.query` and
 * `client.query`, for asserting on parameters and on which one was used.
 *
 * The client is a real EventEmitter, as in pg: emitting `error` on it throws
 * when nothing is listening, which is what crashes the process in production.
 *
 * Test-only: excluded from the build by tsconfig.build.json.
 */
export function fakePool(replies: Record<string, FakeReply> = {}) {
  const statements: string[] = [];
  const release = jest.fn();
  const answer = async (sql: string, _params?: unknown[]) => {
    statements.push(sql);
    const reply = replies[sql] ?? { command: sql };
    if (reply instanceof Error) throw reply;
    return { rows: [], ...reply };
  };
  const poolQuery = jest.fn(answer);
  const clientQuery = jest.fn(answer);
  const client = Object.assign(new EventEmitter(), { query: clientQuery, release });
  const connect = jest.fn(async () => client);
  return {
    pool: { connect, query: poolQuery } as unknown as Pool,
    client: client as unknown as PoolClient,
    connect,
    poolQuery,
    clientQuery,
    statements,
    release,
  };
}

const FIND_USER = 'SELECT id FROM users WHERE auth_id = $1';

/** The caller that `fakePoolWithUser()` finds. */
export const TEST_USER_ID = '0199d1f2-7c3a-7b1e-8f00-1234567890ab';

/** A `fakePool` in which the caller exists, so that user routes let them in. */
export const fakePoolWithUser = (replies: Record<string, FakeReply> = {}) =>
  fakePool({ [FIND_USER]: { command: 'SELECT', rows: [{ id: TEST_USER_ID }] }, ...replies });
