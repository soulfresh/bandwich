import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { AuthToken } from '@bandwich/types';

let app: App | undefined;

function getAdminApp(): App {
  if (app) return app;

  const existing = getApps()[0];
  if (existing) {
    app = existing;
    return app;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  app = initializeApp(projectId ? { projectId } : undefined);
  return app;
}

export async function verifyIdToken(idToken: string): Promise<AuthToken> {
  return await getAuth(getAdminApp()).verifyIdToken(idToken);
}
