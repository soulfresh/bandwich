import { spawnSync } from 'node:child_process';
import type { Command } from 'commander';
import type { Invocation } from './test.ts';

/**
 * Migration names become part of the file name dbmate creates
 * (`<timestamp>_<name>.sql`) and of `dbmate status` output, so keep them to
 * snake_case. dbmate itself accepts anything.
 */
const MIGRATION_NAME = /^[a-z][a-z0-9_]*$/;

/**
 * Map `bw generate db migration <name>` onto the dbmate call that creates
 * the file. dbmate runs in the Compose `tools` profile with packages/db
 * mounted at /db, so the file lands in packages/db/migrations.
 */
export function buildMigrationInvocation(name: string): Invocation {
  if (!MIGRATION_NAME.test(name)) {
    throw new Error(
      `migration name "${name}" must be snake_case: lowercase letters, digits and underscores, starting with a letter (e.g. create_users)`,
    );
  }
  return { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'new', name] };
}

function run(invocation: Invocation, repoRoot: string): void {
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

export function registerGenerate(program: Command, repoRoot: string): void {
  const generate = program
    .command('generate')
    .alias('gen')
    .description('generate files: ./bw generate <package> <kind> [args]')
    .addHelpText(
      'after',
      `
Examples:
  ./bw generate db migration create_users   new dbmate migration in packages/db/migrations
  ./bw gen db migration add_bands           same, short form`,
    );

  const db = generate.command('db').description('generators for packages/db');

  db.command('migration')
    .description('create an empty dbmate migration file (timestamped, forward-only)')
    .argument('<name>', 'snake_case description of the change, e.g. create_users')
    .action(function (this: Command, name: string) {
      let invocation: Invocation;
      try {
        invocation = buildMigrationInvocation(name);
      } catch (e) {
        this.error((e as Error).message);
      }
      run(invocation, repoRoot);
    });
}
