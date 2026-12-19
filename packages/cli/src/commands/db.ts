import { createInterface } from 'node:readline/promises';
import type { Command } from 'commander';
import { dbmate, generateTypes, runSteps, startPostgres, type Invocation } from './run.ts';

/**
 * Map `bw db <action>` onto the Compose and dbmate calls that do it. Pure,
 * so the mapping is unit-tested without Docker.
 *
 * - migrate: apply pending migrations, refresh packages/db/schema.sql, then
 *   regenerate packages/types. `migrate` rather than `up` because the
 *   database already exists.
 * - status: applied and pending migrations.
 * - reset: wipe the dev data volume so the role bootstrap reruns, start
 *   PostgreSQL, apply every migration, regenerate types. The local answer to "undo" in a
 *   forward-only scheme.
 */
export function buildDbInvocations(action: 'migrate' | 'status' | 'reset'): Invocation[] {
  switch (action) {
    case 'migrate':
      return [startPostgres(), dbmate('migrate'), generateTypes()];
    case 'status':
      return [startPostgres(), dbmate('status')];
    case 'reset':
      return [
        { command: 'docker', args: ['compose', 'down', '--volumes', '--remove-orphans'] },
        startPostgres(),
        dbmate('migrate'),
        generateTypes(),
      ];
  }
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
    .description('local dev database: migrate, status, reset (see also generate db migration)');

  db.command('migrate')
    .description('start postgres if needed, apply pending migrations, refresh schema.sql and types')
    .action(() => runSteps(buildDbInvocations('migrate'), repoRoot));

  db.command('status')
    .description('list applied and pending migrations')
    .action(() => runSteps(buildDbInvocations('status'), repoRoot));

  db.command('reset')
    .description(
      'wipe the dev database volume, rerun the role bootstrap, apply every migration, regenerate types',
    )
    .option('-y, --yes', 'do not ask for confirmation')
    .action(async function (this: Command, options: { yes?: boolean }) {
      if (!options.yes && !(await confirmReset())) {
        this.error('reset cancelled; pass --yes to skip the prompt', { exitCode: 1 });
      }
      runSteps(buildDbInvocations('reset'), repoRoot);
    });
}
