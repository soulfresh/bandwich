import pg from 'pg';

type Seed<T> = (client: pg.ClientBase) => Promise<T>;
type Test<T> = (client: pg.ClientBase, seeded: T) => Promise<void>;

/**
 * Connect to the throwaway database as its superuser, the only login that can
 * switch to both `owner` and `application`. Only with-test-db.sh sets these
 * variables, so a test can never reach the dev database by accident.
 */
async function connect(): Promise<pg.Client> {
  const env = process.env;
  if (!env.TEST_DB_PORT) {
    throw new Error('No test database: run these tests with `./bw test queries`');
  }
  const client = new pg.Client({
    host: '127.0.0.1',
    port: Number(env.TEST_DB_PORT),
    database: env.TEST_DB_NAME,
    user: env.TEST_DB_SUPERUSER,
    password: env.TEST_DB_SUPERUSER_PASSWORD,
  });
  await client.connect();
  return client;
}

/** Switch role until the transaction ends, and prove that it happened. */
async function switchRole(client: pg.ClientBase, role: 'owner' | 'application') {
  await client.query(`SET LOCAL ROLE ${role}`);

  const { rows } = await client.query<{ current_user: string }>('SELECT current_user');

  if (rows[0]?.current_user !== role) {
    throw new Error(`Expected to run as ${role}, running as ${rows[0]?.current_user}`);
  }
}

/**
 * Describe the rows a group of tests needs, and get back the function that
 * runs each of those tests. The schema is already in place: the database has
 * every migration applied.
 *
 *     const runTest = setupDB(async (client) => insertUsers(client, [...]));
 *
 *     it('...', () =>
 *       runTest(async (client, seeded) => {
 *         // call a query wrapper with `client`
 *       }));
 *
 * Every `runTest` opens its own connection and, in one transaction, runs the
 * seed as `owner`, runs the test as `application`, then rolls back. Tests
 * share no rows, whatever order or worker they run in.
 *
 * What this cannot show:
 * - `session_user` is the superuser, and `application` never logs in, so its
 *   login and any `ALTER ROLE ... SET` settings are untested.
 * - `now()` does not advance within a test.
 * - After a statement fails, the rest of that test's statements fail too.
 * - A test must not issue BEGIN, COMMIT or ROLLBACK itself.
 */
export function setupDB<T>(seed: Seed<T>): (test: Test<T>) => Promise<void> {
  return async (test) => {
    const client = await connect();
    try {
      await client.query('BEGIN');
      await switchRole(client, 'owner');
      const seeded = await seed(client);
      await switchRole(client, 'application');
      await test(client, seeded);
    } finally {
      // Closing the connection would roll back too; this waits for it.
      try {
        await client.query('ROLLBACK');
      } finally {
        await client.end();
      }
    }
  };
}
