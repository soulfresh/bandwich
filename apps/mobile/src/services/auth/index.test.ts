import { getAuth, signInWithPopup } from 'firebase/auth';
import { firebaseAuth } from '@/testing/firebase-auth';
import { getFirebaseSession, getIdToken, isSignInCancelled, signInWithProvider } from './index';

test.each([
  ['google', 'google.com'],
  ['apple', 'apple.com'],
] as const)('%s opens a popup for %s', async (provider, providerId) => {
  await signInWithProvider(provider);
  expect(signInWithPopup).toHaveBeenCalledWith(getAuth(), expect.objectContaining({ providerId }));
});

test('getIdToken is null when nobody is signed in', async () => {
  firebaseAuth.signedOut();
  await expect(getIdToken()).resolves.toBeNull();
});

test("getIdToken returns the signed-in user's token", async () => {
  const user = firebaseAuth.signedIn();
  await expect(getIdToken()).resolves.toBe(await user.getIdToken());
});

test('getFirebaseSession returns the user and claims without any credentials', async () => {
  const user = firebaseAuth.signedIn({ uid: 'uid-1', email: 'ada@example.com' });
  const session = await getFirebaseSession();
  expect(session).toMatchObject({
    user: { uid: 'uid-1', email: 'ada@example.com' },
    claims: { sub: 'uid-1', email: 'ada@example.com' },
    signInProvider: 'google.com',
  });

  const { stsTokenManager, apiKey } = user.toJSON();
  const logged = JSON.stringify(session);
  for (const secret of [stsTokenManager.accessToken, stsTokenManager.refreshToken, apiKey]) {
    expect(logged).not.toContain(secret);
  }
});

test('getFirebaseSession is null when nobody is signed in', async () => {
  firebaseAuth.signedOut();
  await expect(getFirebaseSession()).resolves.toBeNull();
});

test('closing the popup counts as cancelling, a blocked popup does not', () => {
  expect(isSignInCancelled({ code: 'auth/popup-closed-by-user' })).toBe(true);
  expect(isSignInCancelled({ code: 'auth/cancelled-popup-request' })).toBe(true);
  expect(isSignInCancelled({ code: 'auth/popup-blocked' })).toBe(false);
  expect(isSignInCancelled(new Error('offline'))).toBe(false);
});
