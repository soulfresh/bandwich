// Jest uses this in place of `firebase/auth` in every test, without a call to
// jest.mock(). Tests control who is signed in with @/testing/firebase-auth.
export {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from '@/testing/firebase-auth';
