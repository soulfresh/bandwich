import type { Command } from 'commander';
import {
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
 * `bw dev api`: everything the API needs, in order. The database must be up
 * and current before the server starts, so a pulled branch with a new
 * migration just works. Types and queries are regenerated with schema.sql.
 * The API needs the Auth emulator to verify tokens, and the emulator starts
 * empty, so it is filled from the database once the schema is current.
 * Migration output is shown before the server logs.
 *
 * `bw dev mobile`: the Expo dev server. `args` go to `expo start` unchanged.
 */
export function buildDevInvocations(target: 'api' | 'mobile', args: string[] = []): Invocation[] {
  switch (target) {
    case 'api':
      return [
        startPostgres(),
        startAuthEmulator(),
        dbmate('migrate'),
        generateTypes(),
        generateQueries(),
        syncAuthEmulator(),
        { command: 'pnpm', args: ['dev:api'] },
      ];
    case 'mobile':
      return [{ command: 'pnpm', args: ['dev:mobile', ...args] }];
  }
}

export function registerDev(program: Command, repoRoot: string): void {
  const dev = program.command('dev').description('start a dev server with its dependencies');

  dev
    .command('api')
    .description(
      'start postgres and the auth emulator, apply migrations, regenerate types and queries, then run the API, client and db watchers',
    )
    .action(() => runSteps(buildDevInvocations('api'), repoRoot));

  dev
    .command('mobile')
    .description('build the packages the app imports, then run the Expo dev server')
    .argument('[args...]', 'passed to `expo start`')
    // Expo's options stay in [args...].
    .allowUnknownOption()
    .addHelpText(
      'after',
      `
Examples:
  ./bw dev mobile                Expo dev server; press w, i or a to open the app
  ./bw dev mobile --web          open the web app
  ./bw dev mobile --ios --clear  open the iOS simulator with a cleared Metro cache

Sign-in needs the API and Auth emulator: run ./bw dev api in another terminal.`,
    )
    .action((args: string[]) => runSteps(buildDevInvocations('mobile', args), repoRoot));
}
