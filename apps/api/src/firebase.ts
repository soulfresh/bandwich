import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

let app: App | undefined;

function getAdminApp(): App {
  if (app) return app;
  const existing = getApps()[0];
  if (existing) {
    app = existing;
    return app;
  }
  const projectId = process.env['FIREBASE_PROJECT_ID'];
  app = initializeApp(projectId ? { projectId } : undefined);
  return app;
}

export async function verifyIdToken(idToken: string): Promise<{ uid: string }> {
  const decoded = await getAuth(getAdminApp()).verifyIdToken(idToken);
  return { uid: decoded.uid };
}
