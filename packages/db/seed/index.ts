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
import {
  newUserFactory,
  nullCombinations,
  randomNulls,
  seedFixtures,
  userProfile,
} from '@bandwich/fixtures';
import { usersInitializer } from '@bandwich/types';
import pg from 'pg';
import { parseSeedArgs } from './args.ts';
import { seedConnectionString } from './connection.ts';
import { defaultUserCount, loadNamedUsers, planUsers, USER_SEED } from './plan-users.ts';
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
// One user per combination of null across the nullable columns, read from the schema.
const combinations = nullCombinations(usersInitializer);
if (combinations.length > USER_SEED.warnAboveCombinations) {
  console.warn(
    `${combinations.length} null combinations for users; consider pairwise coverage (USER_SEED in plan-users.ts)`,
  );
}
const plan = planUsers({
  named,
  combinations,
  count:
    args.userCount ??
    defaultUserCount({
      named: named.length,
      combinations: combinations.length,
      minUsers: USER_SEED.minUsers,
    }),
  factory: newUserFactory,
  filler: () => randomNulls(userProfile.nullRates),
});
if (plan.dropped.named > 0 || plan.dropped.combinations > 0) {
  console.warn(
    `--user-count ${args.userCount} dropped ${plan.dropped.named} named users and ${plan.dropped.combinations} null combinations`,
  );
}

const client = new pg.Client({ connectionString: seedConnectionString(process.env) });
await client.connect();
try {
  const inserted = await insertUsers(client, plan.users);
  const { counts } = plan;
  console.log(
    `seeded ${inserted.length} users (${counts.named} named, ${counts.combinations} null combinations, ${counts.generated} random)`,
  );
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
