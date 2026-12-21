/**
 * Seed the local dev database with generated data.
 *
 *   pnpm --filter @bandwich/db seed [--user-count 20] [--seed 42]
 *
 * Needs the workspace packages built (`pnpm build`) because @bandwich/fixtures
 * and @bandwich/types are imported from their dist output.
 *
 * Transaction scope, batching and rerun behaviour live in the human-owned
 * insert functions (users.ts); this file only wires arguments, data and a
 * connection together.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newUserFactory, seedFixtures } from '@bandwich/fixtures';
import pg from 'pg';
import { parseSeedArgs } from './args.ts';
import { seedConnectionString } from './connection.ts';
import { loadNamedUsers, planUsers } from './named-users.ts';
import { insertUsers } from './users.ts';

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

let args;
try {
  args = parseSeedArgs(process.argv.slice(2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(2);
}

if (args.seed !== undefined) seedFixtures(args.seed);

// Named users (you, your band) from the git-ignored local file; see users.example.ts.
const localUsers = new URL('./users.local.ts', import.meta.url);
const named = await loadNamedUsers(() => import(localUsers.href), fileURLToPath(localUsers));
const { users, generated, dropped } = planUsers(named, args.userCount, newUserFactory);
if (dropped > 0) {
  console.warn(
    `--user-count ${args.userCount} keeps the first ${args.userCount} of ${named.length} named users in users.local.ts`,
  );
}

const client = new pg.Client({ connectionString: seedConnectionString(process.env) });
await client.connect();
try {
  const inserted = await insertUsers(client, users);
  console.log(`seeded ${inserted.length} users (${generated} generated)`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
