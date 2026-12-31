import type { Command } from 'commander';
import type { RouteOptions } from '../route/command.ts';
import { PATH_HELP } from '../route/help.ts';
import {
  dbmate,
  generateQueries,
  generateTypes,
  runSteps,
  startPostgres,
  type Invocation,
} from './run.ts';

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
  return dbmate('new', name);
}

/**
 * Map `bw generate types` onto starting the dev database and running Kanel.
 * Does not migrate: the types describe the database as it is.
 */
export function buildTypesInvocations(): Invocation[] {
  return [startPostgres(), generateTypes()];
}

/**
 * Map `bw generate queries` onto starting the dev database and running
 * PgTyped. Does not migrate: queries are checked against the database as it
 * is. With `watch`, keeps running and regenerates when a .sql file changes.
 */
export function buildQueriesInvocations(options: { watch?: boolean }): Invocation[] {
  return [startPostgres(), options.watch ? generateQueries('--watch') : generateQueries()];
}

/**
 * Map `bw generate routes` onto building the API client. Turbo first builds the
 * API, whose compiled types tell the client which routes exist, so a call that
 * no longer matches a route fails here.
 */
export function buildRoutesInvocation(): Invocation {
  return {
    command: 'pnpm',
    args: ['turbo', 'run', 'build', '--filter=@bandwich/api-client', '--output-logs=errors-only'],
  };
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
  ./bw gen db migration add_bands           same, short form
  ./bw gen types                            regenerate packages/types from the dev database
  ./bw gen queries                          regenerate the query functions in packages/db
  ./bw gen routes                           update the route types packages/api-client reads
  ./bw gen api route                        new API route; asks for what it needs
  ./bw gen api route auth/signup            same, with the path given`,
    );

  generate
    .command('types')
    .description('regenerate packages/types (TypeScript and Zod) from the dev database with Kanel')
    .action(() => runSteps(buildTypesInvocations(), repoRoot));

  generate
    .command('queries')
    .description('regenerate typed functions from packages/db/src/queries/*.sql with PgTyped')
    .option('-w, --watch', 'keep running and regenerate when a .sql file changes')
    .action((options: { watch?: boolean }) => runSteps(buildQueriesInvocations(options), repoRoot));

  generate
    .command('routes')
    .description('update the route types from apps/api and check packages/api-client against them')
    .action(() => runSteps([buildRoutesInvocation()], repoRoot));

  const api = generate.command('api').description('generators for apps/api');

  api
    .command('route')
    .description(
      'create an API route with its schemas, test and client method; asks for anything not given',
    )
    .argument('[path]', PATH_HELP)
    .option('--api-version <version>', 'an existing version (v1) or the next one')
    .option('--summary <text>', 'short summary for the API docs')
    .option('--description <text>', 'longer description for the API docs')
    .option('--method <method>', 'POST, GET, PUT, PATCH or DELETE')
    .option(
      '--access <access>',
      'who may call it: private (a valid token) or user (a valid token and a user in our database); public is not supported yet',
    )
    .option('--name <name>', 'camelCase name of the route and its client method')
    .option('--status <status>', 'success status: 200, or 201 for POST')
    .action(async (path: string | undefined, options: Omit<RouteOptions, 'path'>) => {
      // Loaded here because the TypeScript API would slow down every command.
      const { generateRoute } = await import('../route/command.ts');
      const hasTerminal = process.stdin.isTTY && process.stdout.isTTY;
      process.exitCode = await generateRoute({ ...options, path }, repoRoot, {
        loadPrompts: hasTerminal
          ? async () => (await import('../route/prompts.ts')).prompts
          : undefined,
        run: (step) => {
          runSteps([step], repoRoot);
          return Number(process.exitCode);
        },
        write: (text) => process.stderr.write(text),
      });
    });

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
      runSteps([invocation], repoRoot);
    });
}
