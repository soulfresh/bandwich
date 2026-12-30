import type { Users } from '@bandwich/types';
import type { Provider, SeedUser } from './plan-users.ts';

/** What the Auth emulator needs to know about a user in the database. */
export type AuthUserRow = Pick<Users, 'email' | 'first_name' | 'last_name'> & { auth_id: string };

const PROVIDER_IDS: Record<Provider, string> = { google: 'google.com', apple: 'apple.com' };

/** Users who are not in the seed file, or do not say, sign in with Google. */
const DEFAULT_PROVIDERS: Provider[] = ['google'];

/**
 * Build the Firebase users for the Auth emulator. Each user's Firebase uid is
 * their `auth_id`, so a token from the emulator matches the database row.
 *
 * The linked provider account is what makes a user appear in the emulator's
 * sign-in page. Its id is made up from `auth_id`, so it is the same after
 * every restart.
 */
export function toAuthImports(rows: AuthUserRow[], named: SeedUser[]) {
  const providersByAuthId = new Map(named.map((u) => [u.auth_id, u.providers]));
  return rows.map((row) => {
    const displayName = [row.first_name, row.last_name].filter(Boolean).join(' ');
    const providers = providersByAuthId.get(row.auth_id) ?? DEFAULT_PROVIDERS;
    return {
      uid: row.auth_id,
      email: row.email,
      emailVerified: true,
      displayName,
      providerData: providers.map((provider) => ({
        providerId: PROVIDER_IDS[provider],
        uid: `${provider}-${row.auth_id}`,
        email: row.email,
        displayName,
      })),
    };
  });
}

/** The part of an emulator user that the sync compares. */
export interface ExistingAuthUser {
  uid: string;
  email?: string | undefined;
  providerData: { providerId: string }[];
}

/**
 * Decide what to change in an emulator that may already have users. It
 * refuses to import over an existing user, so a changed one is deleted
 * first, which signs them out. Unchanged users are left alone and stay signed
 * in. Users only the emulator knows, who have not signed up yet, are kept.
 */
export function planAuthSync<T extends ExistingAuthUser>(
  wanted: T[],
  existing: ExistingAuthUser[],
): { toDelete: string[]; toImport: T[] } {
  const summary = (u: ExistingAuthUser) =>
    [u.email, ...u.providerData.map((p) => p.providerId).sort()].join(' ');

  const existingByUid = new Map(existing.map((u) => [u.uid, summary(u)]));
  const toImport = wanted.filter((u) => existingByUid.get(u.uid) !== summary(u));

  return {
    toDelete: toImport.filter((u) => existingByUid.has(u.uid)).map((u) => u.uid),
    toImport,
  };
}
