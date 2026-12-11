import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

export function getFirebaseApp(): FirebaseApp {
  if (getApps().length) return getApp();
  return initializeApp({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'placeholder',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'placeholder.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'placeholder',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? 'placeholder',
  });
}
