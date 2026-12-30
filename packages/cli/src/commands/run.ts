import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';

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

export interface BackgroundRun {
  /** Steps to finish first; if one fails, nothing else starts. */
  setup: Invocation[];
  /**
   * Runs for as long as the foreground does. Its output is shown as is, so it
   * should label its own lines; `name` is for messages about the command.
   */
  background: Invocation & { name: string };
  /** Owns the terminal, so it can be interactive. Quitting it ends the run. */
  foreground: Invocation;
}

export interface BackgroundRunOptions {
  write?: (text: string) => void;
  /** How long the background command gets to stop before it is killed. */
  stopTimeoutMs?: number;
  /** Ask the background command for colour, which most tools drop when piped. */
  color?: boolean;
}

/**
 * Run two long-lived commands in one terminal. Resolves to the foreground
 * command's exit code once both have stopped.
 */
export async function runWithBackground(
  { setup, background, foreground }: BackgroundRun,
  repoRoot: string,
  {
    write = (text) => process.stdout.write(text),
    // The API gives itself 8 seconds to finish open requests.
    stopTimeoutMs = 10_000,
    color = process.stdout.isTTY && !process.env.NO_COLOR,
  }: BackgroundRunOptions = {},
): Promise<number> {
  runSteps(setup, repoRoot);
  if (process.exitCode) return Number(process.exitCode);

  const label = `[${background.name}]`;
  // `detached` puts it in a process group of its own. Ctrl-C then reaches only
  // the foreground, and stopping the group also stops what it started.
  const back = spawn(background.command, background.args, {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: color ? { ...process.env, FORCE_COLOR: '1' } : process.env,
    detached: true,
  });
  for (const stream of [back.stdout, back.stderr]) {
    createInterface({ input: stream }).on('line', (line) => write(`${line}\n`));
  }
  let stopping = false;
  back.on('error', (e) => write(`${label} could not start: ${e.message}\n`));
  back.on('close', (code, signal) => {
    if (!stopping) write(`${label} stopped (${signal ?? `exit code ${code}`})\n`);
  });

  const front = spawn(foreground.command, foreground.args, { cwd: repoRoot, stdio: 'inherit' });
  // The terminal already sends Ctrl-C to the foreground command. Outlive it
  // here, so there is something left to stop the background one.
  const ignore = () => {};
  const forward = (signal: NodeJS.Signals) => front.kill(signal);
  process.on('SIGINT', ignore).on('SIGTERM', forward).on('SIGHUP', forward);
  try {
    const [code] = (await once(front, 'exit')) as [number | null];
    return code ?? 1;
  } finally {
    stopping = true;
    if (back.pid !== undefined) await stopGroup(back.pid, stopTimeoutMs);
    process.off('SIGINT', ignore).off('SIGTERM', forward).off('SIGHUP', forward);
  }
}

/** Ask a process group to stop, wait until all of it has, and kill it after the timeout. */
async function stopGroup(pid: number, timeoutMs: number): Promise<void> {
  /** Signal the group (0 only checks); false once nothing is left in it. */
  const signalGroup = (signal: NodeJS.Signals | 0): boolean => {
    try {
      return process.kill(-pid, signal);
    } catch {
      return false;
    }
  };
  const deadline = Date.now() + timeoutMs;
  signalGroup('SIGTERM');
  while (signalGroup(0)) {
    if (Date.now() > deadline) signalGroup('SIGKILL');
    await sleep(50);
  }
}

export const compose = (...args: string[]): Invocation => ({
  command: 'docker',
  args: ['compose', ...args],
});

/** Start the dev PostgreSQL (no-op if already running) and wait until healthy. */
export const startPostgres = (): Invocation => compose('up', '-d', '--wait', 'postgres');

/** Start the Firebase Auth emulator (no-op if already running) and wait until healthy. */
export const startAuthEmulator = (): Invocation => compose('up', '-d', '--wait', 'firebase-auth');

/** Give the Auth emulator, which starts empty, the users in the dev database. */
export const syncAuthEmulator = (): Invocation => ({
  command: 'pnpm',
  args: ['--filter', '@bandwich/db', 'sync-auth'],
});

/**
 * Build the workspace packages that packages/db imports from dist
 * (@bandwich/fixtures, @bandwich/types). A Turbo cache hit when nothing changed.
 */
export const buildDbDependencies = (): Invocation => ({
  command: 'pnpm',
  args: ['turbo', 'run', 'build', '--filter=@bandwich/db^...', '--output-logs=errors-only'],
});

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

/**
 * Regenerate the typed query functions in packages/db from its .sql files
 * with PgTyped, which checks each one against the dev database. Fails if a
 * query no longer matches the schema.
 */
export const generateQueries = (...args: string[]): Invocation => ({
  command: 'pnpm',
  args: ['--filter', '@bandwich/db', 'generate', ...args],
});
