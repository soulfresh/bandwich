import type { Pool, PoolClient } from 'pg';

/** A canned answer for one SQL statement: a result with a command tag, or an error to throw. */
export type FakeReply = { command: string; rows?: unknown[] } | Error;

/**
 * A pg Pool stand-in for unit tests that need no database. Its single client
 * records every statement in `statements` and answers each one from `replies`
 * by exact SQL text. Anything without a reply succeeds with the statement as
 * its command tag and no rows, which is what Postgres returns for BEGIN,
 * COMMIT and ROLLBACK.
 *
 * Test-only: excluded from the build by tsconfig.build.json.
 */
export function fakePool(replies: Record<string, FakeReply> = {}) {
  const statements: string[] = [];
  const release = jest.fn();
  const client = {
    query: jest.fn(async (sql: string) => {
      statements.push(sql);
      const reply = replies[sql] ?? { command: sql };
      if (reply instanceof Error) throw reply;
      return { rows: [], ...reply };
    }),
    release,
  };
  const connect = jest.fn(async () => client);
  return {
    pool: { connect } as unknown as Pool,
    client: client as unknown as PoolClient,
    connect,
    statements,
    release,
  };
}
