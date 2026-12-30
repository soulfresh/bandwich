import type { SeedUser } from './plan-users.ts';

/**
 * Users the dev seed always creates, before the generated ones. Copy this
 * file to users.local.ts (git-ignored) and edit the copy; `./bw db seed`
 * reads users.local.ts if it exists and seeds only generated users if not.
 *
 * Fields you set are kept; the factory fills in the rest. These users come
 * first and count toward `--user-count`; a count smaller than this list
 * keeps the first entries and drops the rest. Dev seeding only; tests
 * build their own data.
 *
 * Everything here is made up. Real names, emails and Firebase uids belong
 * in users.local.ts only.
 */
export const users: SeedUser[] = [
  // You, signed up: your real email and any fixed auth id. The
  // Auth emulator uses it as your Firebase uid. `providers` is how you sign in
  // there: 'google' (the default), 'apple' or both.
  {
    first_name: 'Alex',
    last_name: 'Example',
    email: 'alex@example.com',
    auth_id: 'replace-with-your-firebase-uid',
    providers: ['google', 'apple'],
  },
  // You, invited but not signed up yet: a second address and no auth id.
  { first_name: 'Alex', last_name: 'Example', email: 'alex+invited@example.com', auth_id: null },
  // Band members: real names only; email and auth id are generated. A name set
  // to null is stored as null and left out of the email (`sam.3@example.com`).
  { first_name: 'Sam', last_name: 'Rivera' },
  { first_name: 'Jordan', last_name: 'Lee' },
];
