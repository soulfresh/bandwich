import { authTokenFactory } from '@bandwich/fixtures';

/**
 * A fake of the parts of `firebase/auth` the app uses, which tests get through
 * `__mocks__/firebase/auth.ts`. It remembers who is signed in, as Firebase does.
 * setup-firebase-auth.ts signs a new user in before every test.
 */

/** One part of a JWT: base64url, via bytes because `btoa` rejects most non-English letters. */
const encode = (part: object) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(part))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

function buildUser(...args: Parameters<typeof authTokenFactory.build>) {
  const claims = authTokenFactory.build(...args);
  // Unsigned, like the Auth emulator's tokens.
  const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode(claims)}.`;
  const profile = {
    uid: claims.uid,
    email: claims.email ?? null,
    emailVerified: claims.email_verified ?? false,
    displayName: claims.name ?? null,
    photoURL: claims.picture ?? null,
  };
  return {
    ...profile,
    getIdToken: async () => token,
    getIdTokenResult: async () => ({
      token,
      claims,
      signInProvider: claims.firebase.sign_in_provider,
      expirationTime: new Date(claims.exp * 1000).toUTCString(),
    }),
    // Firebase includes the credentials, which the app must not log.
    toJSON: () => ({
      ...profile,
      stsTokenManager: { accessToken: token, refreshToken: 'fake-refresh-token' },
      apiKey: 'fake-api-key',
    }),
  };
}

type FakeUser = ReturnType<typeof buildUser>;

const auth = {
  currentUser: null as FakeUser | null,
  authStateReady: async () => {},
};

/** Who Firebase says is signed in. Set it before rendering. */
export const firebaseAuth = {
  /** Sign a user in, with any token claims the test cares about. */
  signedIn(claims?: Parameters<typeof authTokenFactory.build>[0]): FakeUser {
    return (auth.currentUser = buildUser(claims));
  },
  signedOut(): void {
    auth.currentUser = null;
  },
};

// The rest stands in for the exports of `firebase/auth`. To make a call fail:
//   jest.mocked(signOut).mockRejectedValueOnce(new FirebaseError(code, message));
// Use `Once`: `clearMocks` does not undo other overrides between tests.

export const getAuth = () => auth;
export const connectAuthEmulator = jest.fn();

export class OAuthProvider {
  constructor(readonly providerId: string) {}
}

export class GoogleAuthProvider extends OAuthProvider {
  constructor() {
    super('google.com');
  }
}

export const signInWithPopup = jest.fn(async (_auth: unknown, provider: OAuthProvider) => {
  auth.currentUser = buildUser({}, { transient: { signInProvider: provider.providerId } });
  return { user: auth.currentUser };
});

export const signOut = jest.fn(async () => firebaseAuth.signedOut());
