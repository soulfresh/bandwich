import type { UsersInitializer } from '@bandwich/types';

/**
 * A user the seed always creates. Fields given are kept as written; the
 * factory fills in the rest (a band member with only names gets a generated
 * email and auth id).
 */
export type SeedUser = Partial<UsersInitializer>;

/** The part of a Fishery factory the seed uses. */
export interface UserBuilder {
  build(params?: SeedUser): UsersInitializer;
  buildList(count: number): UsersInitializer[];
}

export interface PlannedUsers {
  users: UsersInitializer[];
  /** How many users the factory generated to fill the count. */
  generated: number;
  /** How many named users did not fit in the count. */
  dropped: number;
}

/**
 * Named users first, in file order, then generated users to fill `count`.
 * `count` includes the named users; when there are more named users than
 * `count`, the list is truncated to the first `count`.
 */
export function planUsers(named: SeedUser[], count: number, factory: UserBuilder): PlannedUsers {
  const kept = named.slice(0, count);
  return {
    users: [...kept.map((u) => factory.build(u)), ...factory.buildList(count - kept.length)],
    generated: count - kept.length,
    dropped: named.length - kept.length,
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
  return users as SeedUser[];
}
