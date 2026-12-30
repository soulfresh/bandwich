/**
 * Fill the Firebase Auth emulator with the users in the local dev database.
 *
 *   pnpm --filter @bandwich/db sync-auth
 *
 * The emulator forgets its users when it stops, so `./bw dev api` and
 * `./bw db seed` run this after starting it. Which users exist comes from the
 * database; how they sign in comes from users.local.ts (`providers`).
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import pg from 'pg';
import { planAuthSync, toAuthImports, type ExistingAuthUser } from './auth-users.ts';
import { seedConnectionString } from './connection.ts';
import { listAuthUsers } from './list-auth-users.ts';
import { loadNamedUsers } from './plan-users.ts';

/** The most users Firebase lists, deletes or imports in one call. */
const BATCH_SIZE = 1000;

async function listAll(auth: Auth): Promise<ExistingAuthUser[]> {
  const users: ExistingAuthUser[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(BATCH_SIZE, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// Always the emulator, never a real project: the host is set here rather than
// read from the environment, and `demo-` projects exist only in emulators.
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
const auth = getAuth(initializeApp({ projectId: 'demo-bandwich' }));

const localUsers = new URL('./users.local.ts', import.meta.url);
const client = new pg.Client({ connectionString: seedConnectionString(process.env) });
try {
  const named = await loadNamedUsers(() => import(localUsers.href), fileURLToPath(localUsers));
  await client.connect();
  const users = toAuthImports(await listAuthUsers(client), named);
  const { toDelete, toImport } = planAuthSync(users, await listAll(auth));
  for (let i = 0; i < toDelete.length; i += BATCH_SIZE) {
    await auth.deleteUsers(toDelete.slice(i, i + BATCH_SIZE));
  }
  let failed = 0;
  for (let i = 0; i < toImport.length; i += BATCH_SIZE) {
    const batch = toImport.slice(i, i + BATCH_SIZE);
    const result = await auth.importUsers(batch);
    failed += result.failureCount;
    for (const { index, error } of result.errors) {
      console.error(`could not import ${batch[index]?.uid}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  console.log(`auth emulator: ${users.length - failed} users ready to sign in`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
