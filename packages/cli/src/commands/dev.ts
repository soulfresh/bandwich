import type { Command } from 'commander';
import { dbmate, generateTypes, runSteps, startPostgres, type Invocation } from './run.ts';

/**
 * `bw dev api`: everything the API needs, in order. The database must be up
 * and current before the server starts, so a pulled branch with a new
 * migration just works. Types are regenerated with schema.sql. Migration output is shown before the server logs.
 */
export function buildDevInvocations(target: 'api'): Invocation[] {
  switch (target) {
    case 'api':
      return [
        startPostgres(),
        dbmate('migrate'),
        generateTypes(),
        { command: 'pnpm', args: ['dev:api'] },
      ];
  }
}

export function registerDev(program: Command, repoRoot: string): void {
  const dev = program.command('dev').description('start a dev server with its dependencies');

  dev
    .command('api')
    .description(
      'start postgres, apply migrations, regenerate types, then run the API and client watchers',
    )
    .action(() => runSteps(buildDevInvocations('api'), repoRoot));
}
