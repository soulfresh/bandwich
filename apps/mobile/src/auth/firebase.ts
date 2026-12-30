import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';

export function getFirebaseApp(): FirebaseApp {
  if (getApps().length) return getApp();
  return initializeApp({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'placeholder',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'placeholder.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'placeholder',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? 'placeholder',
  });
}

let auth: Auth | undefined;

/** Firebase Auth, pointed at the local emulator when its URL is configured. */
export function getFirebaseAuth(): Auth {
  if (auth) return auth;

  auth = getAuth(getFirebaseApp());

  const emulatorUrl = process.env.EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (emulatorUrl) connectAuthEmulator(auth, emulatorUrl);

  return auth;
}
