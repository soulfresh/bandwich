import { spawnSync } from 'node:child_process';

export interface Invocation {
  command: string;
  args: string[];
}

export interface RunOptions {
  /** Run every step even after one fails; the exit code is the first failure. */
  keepGoing?: boolean;
}

/**
 * Run invocations in order from the repo root, inheriting stdio. Stops at the
 * first non-zero exit unless keepGoing is set. Sets process.exitCode to the
 * first non-zero status, or 0.
 */
export function runSteps(steps: Invocation[], repoRoot: string, options: RunOptions = {}): void {
  let exitCode = 0;
  for (const step of steps) {
    const result = spawnSync(step.command, step.args, { cwd: repoRoot, stdio: 'inherit' });
    if (result.error) throw result.error;
    const status = result.status ?? 1;
    if (status !== 0) {
      exitCode ||= status;
      if (!options.keepGoing) break;
    }
  }
  process.exitCode = exitCode;
}

export const compose = (...args: string[]): Invocation => ({
  command: 'docker',
  args: ['compose', ...args],
});

/** Start the dev PostgreSQL (no-op if already running) and wait until healthy. */
export const startPostgres = (): Invocation => compose('up', '-d', '--wait', 'postgres');

/** Run a dbmate subcommand in the Compose tools profile against the dev database. */
export const dbmate = (...args: string[]): Invocation => compose('run', '--rm', 'dbmate', ...args);

/**
 * Regenerate packages/types from the dev database with Kanel. Runs after
 * every local migrate, beside the schema.sql dump, so the committed types
 * and schema.sql change together.
 */
export const generateTypes = (): Invocation => ({
  command: 'pnpm',
  args: ['--filter', '@bandwich/types', 'generate'],
});
