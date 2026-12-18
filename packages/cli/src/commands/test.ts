import { spawnSync } from 'node:child_process';
import type { Command } from 'commander';

export interface TestOptions {
  quiet?: boolean;
}

export interface Invocation {
  command: string;
  args: string[];
}

const DB_RUNNER = 'packages/db/scripts/test.sh';

/**
 * Map a `bw test` call onto the command that actually runs the tests.
 * Pure, so the mapping can be unit-tested without spawning anything.
 */
export function buildTestInvocation(
  pkg: string | undefined,
  rest: string[],
  options: TestOptions,
): Invocation {
  if (pkg === undefined) {
    return { command: 'pnpm', args: ['test'] };
  }
  if (pkg === 'db') {
    const args = options.quiet ? [] : ['--verbose'];
    return { command: DB_RUNNER, args: [...args, ...toPgProveArgs(rest)] };
  }
  return { command: 'pnpm', args: ['--filter', `@bandwich/${pkg}`, 'test', ...rest] };
}

/**
 * pg_prove options that take a value. Spelled `--match readonly` on the
 * command line, they are forwarded as one token, `--match=readonly`, so the
 * runner (which treats every dash-less argument as a test file) never
 * mistakes the value for a file. Short forms are expanded to their long name.
 */
const VALUE_FLAGS: Record<string, string> = {
  '-x': '--match',
  '--match': '--match',
  '-s': '--schema',
  '--schema': '--schema',
  '-j': '--jobs',
  '--jobs': '--jobs',
  '--formatter': '--formatter',
  '--set': '--set',
  '--pset': '--pset',
  '--state': '--state',
  '--rules': '--rules',
  '--archive': '--archive',
  '-a': '--archive',
};

function toPgProveArgs(rest: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    const long = VALUE_FLAGS[arg];
    if (long !== undefined && i + 1 < rest.length) {
      out.push(`${long}=${valueFor(long, rest[++i]!)}`);
    } else if (arg.startsWith('--match=')) {
      out.push(`--match=${valueFor('--match', arg.slice('--match='.length))}`);
    } else {
      out.push(toPgProveArg(arg));
    }
  }
  return out;
}

/**
 * pg_prove's --match replaces runtests()' default `^test` pattern outright,
 * so an unanchored regex would also match pgTAP's own functions and run them
 * as tests. Anchor it unless the author already did.
 */
function valueFor(flag: string, value: string): string {
  if (flag === '--match' && !value.startsWith('^')) return `^test.*(${value})`;
  return value;
}

/**
 * `roles` and `roles.sql` become `/tests/roles.sql`, the path inside the test
 * container. Anything with a slash or a leading dash is passed through.
 */
function toPgProveArg(arg: string): string {
  if (arg.startsWith('-') || arg.includes('/')) return arg;
  return `/tests/${arg.endsWith('.sql') ? arg : `${arg}.sql`}`;
}

export function registerTest(program: Command, repoRoot: string): void {
  program
    .command('test')
    .description('run tests: all packages, one package, or db test files')
    .argument('[package]', 'workspace package short name, e.g. db, api, ui')
    .argument('[args...]', 'for db: test file names (roles, roles.sql) or pg_prove flags')
    .option('-q, --quiet', 'for db: do not pass --verbose to pg_prove')
    // Unknown options (pg_prove flags) stay in [args...]; -q is still parsed
    // wherever it appears.
    .allowUnknownOption()
    .addHelpText(
      'after',
      `
Examples:
  ./bw test                 pnpm test (every package through Turbo)
  ./bw test api             tests for @bandwich/api
  ./bw test db              every pgTAP file, verbose, in a throwaway container
  ./bw test db roles        just tests/roles.sql
  ./bw test db roles --match readonly   one test (regex on function names)
  ./bw test db roles --timer   extra flags go to pg_prove`,
    )
    .action((pkg: string | undefined, args: string[], options: TestOptions) => {
      const { command, args: cmdArgs } = buildTestInvocation(pkg, args, options);
      const result = spawnSync(command, cmdArgs, { cwd: repoRoot, stdio: 'inherit' });
      if (result.error) throw result.error;
      process.exitCode = result.status ?? 1;
    });
}
