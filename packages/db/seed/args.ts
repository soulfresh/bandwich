import { parseArgs } from 'node:util';

export interface SeedArgs {
  /** How many users to seed in all; undefined means the computed default (see plan-users.ts). */
  userCount: number | undefined;
  /** Fixed seed for repeatable data; undefined means different data every run. */
  seed: number | undefined;
}

function integer(flag: string, raw: string, min: number): number {
  if (!/^-?\d+$/.test(raw) || Number(raw) < min) {
    throw new Error(
      `${flag} must be an integer${min > 0 ? ` of at least ${min}` : ''}, got "${raw}"`,
    );
  }
  return Number(raw);
}

/**
 * Parse `pnpm --filter @bandwich/db seed [--user-count N] [--seed N]`.
 * `<entity>Count` flags ask the factories for N generated objects, the same
 * naming the factory helpers use (`userCount` for N random users, `users`
 * for partially populated ones).
 */
export function parseSeedArgs(argv: string[]): SeedArgs {
  const { values } = parseArgs({
    // pnpm forwards a literal "--" when called as `pnpm seed -- <args>`.
    args: argv[0] === '--' ? argv.slice(1) : argv,
    strict: true,
    allowNegative: false,
    options: {
      'user-count': { type: 'string' },
      seed: { type: 'string' },
    },
  });
  return {
    userCount:
      values['user-count'] === undefined
        ? undefined
        : integer('--user-count', values['user-count'], 1),
    seed: values.seed === undefined ? undefined : integer('--seed', values.seed, -Infinity),
  };
}
