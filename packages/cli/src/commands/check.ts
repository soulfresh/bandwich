import type { Command } from 'commander';
import { runSteps, type Invocation } from './run.ts';

const turbo = (...args: string[]): Invocation => ({
  command: 'pnpm',
  args: ['exec', 'turbo', 'run', ...args],
});

/**
 * `bw check`: ESLint (every package, plus root files through lint:root;
 * Squawk in db), tsc, and Prettier across the repo, read-only. One Turbo run
 * with --continue, so every failure is reported rather than only the first.
 */
export function buildCheckInvocations(): Invocation[] {
  return [turbo('lint', 'lint:root', 'typecheck', 'format:check', '--continue')];
}

/**
 * `bw fix`: the same checks, applying automatic fixes. ESLint fixes run
 * before Prettier so Prettier has the last word on formatting; typecheck has
 * nothing to fix and runs alongside lint:fix to report what is left. Prettier
 * lists only the files it changed.
 */
export function buildFixInvocations(): Invocation[] {
  return [
    turbo('lint:fix', 'lint:root:fix', 'typecheck', '--continue'),
    turbo('format', '--', '--list-different'),
  ];
}

export function registerCheck(program: Command, repoRoot: string): void {
  program
    .command('check')
    .description('lint, typecheck, and check formatting in every package')
    .action(() => runSteps(buildCheckInvocations(), repoRoot));

  program
    .command('fix')
    .description('like check, but apply ESLint fixes and Prettier formatting')
    .action(() => runSteps(buildFixInvocations(), repoRoot, { keepGoing: true }));
}
