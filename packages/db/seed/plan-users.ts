import type { UsersInitializer } from '@bandwich/types';

/**
 * Tuning for how many users the dev seed creates. Edit these rather than
 * passing flags every run; `--user-count` overrides the computed default.
 * How often filler users have null columns is `userProfile` in
 * @bandwich/fixtures, beside the factories.
 */
export const USER_SEED = {
  /** The default count is never below this, so there is always random filler. */
  minUsers: 20,
  /** Warn when the null combinations pass this; consider pairwise instead. */
  warnAboveCombinations: 32,
};

/** The sign-in methods the Auth emulator can link to a seeded user. */
const PROVIDERS = ['google', 'apple'] as const;
export type Provider = (typeof PROVIDERS)[number];

/**
 * A user the seed always creates. Fields given are kept as written; the
 * factory fills in the rest (a band member with only names gets a generated
 * email and auth id).
 */
export type SeedUser = Partial<UsersInitializer> & {
  /**
   * How this user signs in to the Auth emulator; Google if unset. Never
   * written to the database. Needs an explicit `auth_id`, which is how the
   * emulator sync finds this entry again (see sync-auth.ts).
   */
  providers?: Provider[];
};

/** The part of a Fishery factory the seed uses. */
export interface UserBuilder {
  build(params?: Partial<UsersInitializer>): UsersInitializer;
}

/**
 * Without `--user-count`: every named user and one user per null
 * combination, raised to `minUsers` so some random filler follows.
 */
export function defaultUserCount(n: {
  named: number;
  combinations: number;
  minUsers: number;
}): number {
  return Math.max(n.minUsers, n.named + n.combinations);
}

export interface UserPlan {
  users: UsersInitializer[];
  counts: { named: number; combinations: number; generated: number };
  /** Named users and combinations that did not fit in the count. */
  dropped: { named: number; combinations: number };
}

/**
 * The users to seed, in order: named users (file order), one per null
 * combination, then filler users to reach `count`. `count` includes every
 * group; a smaller count truncates from the end, so combinations go before
 * named users do. `filler` is called once per filler user for its
 * overrides (random nulls).
 */
export function planUsers(input: {
  named: SeedUser[];
  combinations: SeedUser[];
  count: number;
  factory: UserBuilder;
  filler: () => SeedUser;
}): UserPlan {
  const { named, combinations, count, factory, filler } = input;
  const keptNamed = named.slice(0, count);
  const keptCombinations = combinations.slice(0, count - keptNamed.length);
  const generated = count - keptNamed.length - keptCombinations.length;
  return {
    users: [
      ...keptNamed.map(({ providers: _providers, ...u }) => factory.build(u)),
      ...keptCombinations.map((u) => factory.build(u)),
      ...Array.from({ length: generated }, () => factory.build(filler())),
    ],
    counts: { named: keptNamed.length, combinations: keptCombinations.length, generated },
    dropped: {
      named: named.length - keptNamed.length,
      combinations: combinations.length - keptCombinations.length,
    },
  };
}

/**
 * Load the `users` export of the git-ignored local file. A missing file
 * means no named users; any other failure (a syntax error, a bad export) is
 * thrown so a broken local file is not silently ignored.
 *
 * `load` imports the file; index.ts passes a dynamic import of
 * users.local.ts, tests pass a stub.
 */
export async function loadNamedUsers(
  load: () => Promise<unknown>,
  path: string,
): Promise<SeedUser[]> {
  let mod: unknown;
  try {
    mod = await load();
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === 'ERR_MODULE_NOT_FOUND' && err.message.includes(path)) return [];
    throw e;
  }
  const users = (mod as { users?: unknown }).users;
  if (!Array.isArray(users)) {
    throw new Error(`${path} must export \`users\`, an array of SeedUser`);
  }
  for (const user of users as SeedUser[]) checkProviders(user, path);
  return users as SeedUser[];
}

function checkProviders(user: SeedUser, path: string): void {
  if (!user.providers) return;

  const who = user.email ?? user.auth_id ?? user.first_name ?? 'a user';
  if (!user.auth_id) {
    throw new Error(`${path}: ${who} has \`providers\`, so it needs an auth_id`);
  }

  const unknown = user.providers.filter((p) => !PROVIDERS.includes(p));
  if (unknown.length > 0) {
    throw new Error(`${path}: ${who} has unknown providers: ${unknown.join(', ')}`);
  }
}
