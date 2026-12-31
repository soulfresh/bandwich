import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { Platform } from 'react-native';
import { getFirebaseAuth } from './firebase';

export type Provider = 'google' | 'apple';

/**
 * Sign-in uses a browser popup. iOS and Android need native sign-in, which
 * needs a development build.
 */
export function isSignInSupported(): boolean {
  return Platform.OS === 'web';
}

/** Call directly from a press handler, or the browser blocks the popup. */
export async function signInWithProvider(provider: Provider): Promise<void> {
  await signInWithPopup(
    getFirebaseAuth(),
    provider === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com'),
  );
}

const CANCELLED_CODES = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

/** Whether sign-in failed because the user gave up, which is not an error. */
export function isSignInCancelled(error: unknown): boolean {
  return CANCELLED_CODES.includes((error as { code?: string } | null)?.code ?? '');
}

/** Whether Firebase remembers a user from an earlier visit. */
export async function hasSignedInUser(): Promise<boolean> {
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return auth.currentUser !== null;
}

/** The signed-in user's ID token, refreshed by Firebase when it is about to expire. */
export async function getIdToken(): Promise<string | null> {
  return (await getFirebaseAuth().currentUser?.getIdToken()) ?? null;
}

/**
 * Everything Firebase says about the signed-in user, for debugging: the user
 * and the claims our API reads from the ID token. The tokens are left out, as
 * anyone holding one can act as the user.
 */
export async function getFirebaseSession() {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;

  const details = user.toJSON() as Record<string, unknown>;
  delete details.stsTokenManager;
  delete details.apiKey;

  const { claims, signInProvider, expirationTime } = await user.getIdTokenResult();
  return { user: details, claims, signInProvider, expirationTime };
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(getFirebaseAuth());
}
