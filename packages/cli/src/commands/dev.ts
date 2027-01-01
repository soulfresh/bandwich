import type { Command } from 'commander';
import {
  dbmate,
  generateQueries,
  generateTypes,
  runSteps,
  runWithBackground,
  startAuthEmulator,
  startPostgres,
  syncAuthEmulator,
  type BackgroundRun,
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
 *
 * `bw dev ui`: Storybook for packages/ui. `args` go to `storybook dev` unchanged.
 */
export function buildDevInvocations(
  target: 'api' | 'mobile' | 'ui',
  args: string[] = [],
): Invocation[] {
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
    case 'ui':
      return [{ command: 'pnpm', args: ['dev:storybook', ...args] }];
  }
}

/**
 * `bw dev all`: the API and the Expo dev server in one terminal. Expo runs in
 * the foreground because it turns off its keyboard shortcuts without a
 * terminal. The shared packages are built up front so that the two
 * scripts do not build them at the same time.
 */
export function buildDevAll(expoArgs: string[]): BackgroundRun {
  const api = buildDevInvocations('api');
  const [app] = buildDevInvocations('mobile', expoArgs) as [Invocation];
  return {
    setup: [
      ...api.slice(0, -1),
      {
        command: 'pnpm',
        args: [
          'turbo',
          'run',
          'build',
          '--filter=@bandwich/api^...',
          '--filter=@bandwich/mobile^...',
          '--output-logs=errors-only',
        ],
      },
    ],
    background: { name: 'api', ...api.at(-1)! },
    foreground: app,
  };
}

export function registerDev(program: Command, repoRoot: string): void {
  const dev = program.command('dev').description('start a dev server with its dependencies');

  dev
    .command('api')
    .description(
      'start postgres and the auth emulator, apply migrations, regenerate types and queries, then run the API and the watchers for its packages',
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

Sign-in needs the API and Auth emulator: use ./bw dev all instead, or run
./bw dev api in another terminal.`,
    )
    .action((args: string[]) => {
      runSteps(buildDevInvocations('mobile', args), repoRoot);
    });

  dev
    .command('ui')
    .description('run Storybook for the shared components in packages/ui and open it')
    .argument('[args...]', 'passed to `storybook dev`')
    // Storybook opens a browser only with --open, and has no --no-open.
    .option('--no-open', 'do not open a browser')
    .allowUnknownOption()
    .addHelpText(
      'after',
      `
Examples:
  ./bw dev ui               open Storybook, on http://localhost:6006
  ./bw dev ui --no-open     start it without opening a browser
  ./bw dev ui --port 6007   use another port

Set BROWSER in packages/ui/.env.local to choose the browser, e.g. BROWSER=safari.`,
    )
    .action((args: string[], options: { open: boolean }) => {
      const rest = args.filter((arg) => arg !== '--open');
      const storybookArgs = options.open ? ['--open', ...rest] : rest;
      runSteps(buildDevInvocations('ui', storybookArgs), repoRoot);
    });

  dev
    .command('all')
    .description('run the API (see dev api) and the Expo dev server together in one terminal')
    .argument('[args...]', 'passed to `expo start`')
    .allowUnknownOption()
    .addHelpText(
      'after',
      `
Examples:
  ./bw dev all          everything; press w, i or a to open the app
  ./bw dev all --web    open the web app

Lines from the API and its watchers start with [api], [schemas], [client], [logger] or [db]. Quitting Expo (Ctrl-C) stops the API too.
PostgreSQL and the Auth emulator keep running.`,
    )
    .action(async (args: string[]) => {
      process.exitCode = await runWithBackground(buildDevAll(args), repoRoot);
    });
}
