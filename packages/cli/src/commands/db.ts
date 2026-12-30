import { createInterface } from 'node:readline/promises';
import type { Command } from 'commander';
import {
  buildDbDependencies,
  compose,
  dbmate,
  generateQueries,
  generateTypes,
  runSteps,
  startAuthEmulator,
  startPostgres,
  syncAuthEmulator,
  type Invocation,
} from './run.ts';

/**
 * Map `bw db <action>` onto the Compose and dbmate calls that do it. Pure,
 * so the mapping is unit-tested without Docker.
 *
 * - migrate: apply pending migrations, refresh packages/db/schema.sql, then
 *   regenerate packages/types and the query functions in packages/db.
 *   `migrate` rather than `up` because the database already exists.
 * - status: applied and pending migrations.
 */
export function buildDbInvocations(action: 'migrate' | 'status'): Invocation[] {
  switch (action) {
    case 'migrate':
      return [startPostgres(), dbmate('migrate'), generateTypes(), generateQueries()];
    case 'status':
      return [startPostgres(), dbmate('status')];
  }
}

/**
 * `bw db seed` uses this seed unless --seed is given, so the dev database
 * gets the same users every time.
 */
export const DEFAULT_SEED = '1';

export interface SeedOptions {
  userCount?: string;
  seed?: string;
}

/**
 * Map `bw db seed` onto: start PostgreSQL and the Auth emulator, build the workspace packages the
 * seed script imports from dist (@bandwich/fixtures, @bandwich/types; a
 * Turbo cache hit when nothing changed), run packages/db's seed script.
 * Then give the emulator the same users. Does not migrate. Values pass through unchecked; the seed script validates
 * them.
 */
export function buildSeedInvocations(options: SeedOptions): Invocation[] {
  const args = ['--seed', options.seed ?? DEFAULT_SEED];
  if (options.userCount !== undefined) args.push('--user-count', options.userCount);
  return [
    startPostgres(),
    startAuthEmulator(),
    buildDbDependencies(),
    { command: 'pnpm', args: ['--filter', '@bandwich/db', 'seed', '--', ...args] },
    syncAuthEmulator(),
  ];
}

/**
 * Map `bw db reset` onto: wipe the dev data volume so the role bootstrap
 * reruns, start PostgreSQL and the Auth emulator, apply every migration, regenerate types and
 * queries, then seed with the default seed unless seeding is off. The local
 * answer to "undo" in a forward-only scheme.
 */
export function buildResetInvocations(options: { seed: boolean }): Invocation[] {
  const reset = [
    compose('down', '--volumes', '--remove-orphans'),
    startPostgres(),
    startAuthEmulator(),
    dbmate('migrate'),
    generateTypes(),
    generateQueries(),
  ];
  // The seed steps start both services first, which the reset already did.
  return options.seed ? [...reset, ...buildSeedInvocations({}).slice(2)] : reset;
}

/** `bw db psql` connects as this role unless --user is given: the role the API and seed use. */
export const DEFAULT_PSQL_USER = 'application';

/**
 * Map `bw db psql` onto: start PostgreSQL, then run psql inside the
 * container, so no local client is needed and the container's trusted
 * local socket means no password. The database name comes from the
 * container's POSTGRES_DB. Extra arguments go to psql unchanged, passed as
 * positional parameters so the shell never parses them.
 */
export function buildPsqlInvocations(options: { user?: string }, psqlArgs: string[]): Invocation[] {
  return [
    startPostgres(),
    compose(
      'exec',
      '-e',
      `PGUSER=${options.user ?? DEFAULT_PSQL_USER}`,
      'postgres',
      'sh',
      '-c',
      'exec psql -d "$POSTGRES_DB" "$@"',
      'psql',
      ...psqlArgs,
    ),
  ];
}

async function confirmReset(): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      'This deletes every row in the local dev database and reruns the role bootstrap. Continue? [y/N] ',
    );
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

export function registerDb(program: Command, repoRoot: string): void {
  const db = program
    .command('db')
    .description(
      'local dev database: migrate, seed, status, psql, reset (see also generate db migration)',
    );

  db.command('migrate')
    .description(
      'start postgres if needed, apply pending migrations, refresh schema.sql, types and queries',
    )
    .action(() => runSteps(buildDbInvocations('migrate'), repoRoot));

  db.command('seed')
    .description('insert generated data into the dev database (same data every run by default)')
    .option(
      '--user-count <n>',
      'users in all (default: named + one per null combination, at least 20)',
    )
    .option('--seed <n>', `seed for the generated data (default: ${DEFAULT_SEED})`)
    .action((options: SeedOptions) => runSteps(buildSeedInvocations(options), repoRoot));

  db.command('status')
    .description('list applied and pending migrations')
    .action(() => runSteps(buildDbInvocations('status'), repoRoot));

  db.command('psql')
    .description('open psql on the dev database (extra psql arguments go after --)')
    .option('--user <role>', `role to connect as (default: ${DEFAULT_PSQL_USER})`)
    .argument('[psqlArgs...]', 'passed to psql, e.g. -- -c "select count(*) from users"')
    .action((psqlArgs: string[], options: { user?: string }) =>
      runSteps(buildPsqlInvocations(options, psqlArgs), repoRoot),
    );

  db.command('reset')
    .description(
      'wipe the dev database volume, rerun the role bootstrap, apply every migration, regenerate types and queries, seed',
    )
    .option('-y, --yes', 'do not ask for confirmation')
    .option('--no-seed', 'skip seeding after the migrations')
    .addHelpText(
      'after',
      '\nSeeds with the defaults of `bw db seed`; --seed and --user-count are not accepted here.\nFor other values, run `bw db reset --no-seed`, then `bw db seed --seed <n> --user-count <n>`.',
    )
    .action(async function (this: Command, options: { yes?: boolean; seed: boolean }) {
      if (!options.yes && !(await confirmReset())) {
        this.error('reset cancelled; pass --yes to skip the prompt', { exitCode: 1 });
      }
      runSteps(buildResetInvocations({ seed: options.seed }), repoRoot);
    });
}
