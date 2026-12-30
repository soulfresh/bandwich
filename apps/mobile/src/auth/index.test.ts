import { signInWithPopup } from 'firebase/auth';
import { getIdToken, isSignInCancelled, signInWithProvider } from './index';

const mockAuth: { currentUser: null | { getIdToken: () => Promise<string> } } = {
  currentUser: null,
};
jest.mock('./firebase', () => ({ getFirebaseAuth: () => mockAuth }));
jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: function () {
    return { providerId: 'google.com' };
  },
  OAuthProvider: function (providerId: string) {
    return { providerId };
  },
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
}));

afterEach(() => {
  mockAuth.currentUser = null;
});

test.each([
  ['google', 'google.com'],
  ['apple', 'apple.com'],
] as const)('%s opens a popup for %s', async (provider, providerId) => {
  await signInWithProvider(provider);
  expect(signInWithPopup).toHaveBeenCalledWith(mockAuth, expect.objectContaining({ providerId }));
});

test('getIdToken is null when nobody is signed in', async () => {
  await expect(getIdToken()).resolves.toBeNull();
});

test("getIdToken returns the signed-in user's token", async () => {
  mockAuth.currentUser = { getIdToken: async () => 'tok' };
  await expect(getIdToken()).resolves.toBe('tok');
});

test('closing the popup counts as cancelling, a blocked popup does not', () => {
  expect(isSignInCancelled({ code: 'auth/popup-closed-by-user' })).toBe(true);
  expect(isSignInCancelled({ code: 'auth/cancelled-popup-request' })).toBe(true);
  expect(isSignInCancelled({ code: 'auth/popup-blocked' })).toBe(false);
  expect(isSignInCancelled(new Error('offline'))).toBe(false);
});
