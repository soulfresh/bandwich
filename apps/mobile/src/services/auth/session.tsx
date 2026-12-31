import { use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@bandwich/api-client';
import { api } from '@/api';
import {
  getFirebaseSession,
  hasSignedInUser,
  isSignInCancelled,
  isSignInSupported,
  signInWithProvider,
  signOut as authSignOut,
  type Provider,
} from '@/services/auth';
import { SessionContext, type SessionState } from '@/services/auth/session-context';
import { authLogger } from '@/services/logging';

type Attempt = 'Sign-in' | 'Session restore';

/** Log why an attempt failed, and return what to tell the user, if anything. */
function reportFailure(attempt: Attempt, error: unknown): string | undefined {
  if (isSignInCancelled(error)) {
    authLogger.info('Sign-in cancelled');
    return undefined;
  }
  if (error instanceof ApiError && error.code === 'account_not_found') {
    authLogger.warn('No Bandwich account for this user');
    return 'No Bandwich account for this user.';
  }
  authLogger.warn(`${attempt} failed`, error);
  return 'Could not sign in. Try again.';
}

async function logFirebaseSession(): Promise<void> {
  try {
    authLogger.debug('Auth session:', await getFirebaseSession());
  } catch (e) {
    // Only a log line, so it must not fail the sign-in.
    authLogger.debug('Could not read the Auth session', e);
  }
}

/** Run a Firebase step that resolves to whether there is a user, then log in to the API. */
async function establishSession(
  attempt: Attempt,
  hasUser: () => Promise<boolean>,
): Promise<SessionState> {
  try {
    if (!(await hasUser())) return { status: 'signed-out' };
    await logFirebaseSession();
    const { userId } = await api.login();

    authLogger.info('Signed in', { userId });
    return { status: 'signed-in', userId };
  } catch (e) {
    return { status: 'signed-out', error: reportFailure(attempt, e) };
  }
}

/**
 * Who is signed in, to both Firebase and our API: a session is `signed-in`
 * only once the API has accepted the Firebase token and returned a user id.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading' });

  // Restore the user Firebase remembers from an earlier visit.
  useEffect(() => {
    void establishSession('Session restore', async () => {
      if (!isSignInSupported()) {
        authLogger.debug('Sign-in is not supported on this platform');
        return false;
      }

      authLogger.debug('Restoring session...');
      const hasUser = await hasSignedInUser();

      authLogger.debug('Session restored?', hasUser);
      return hasUser;
    }).then(setSession);
  }, []);

  const signIn = useCallback(async (provider: Provider) => {
    authLogger.info('Signing in', { provider });
    setSession({ status: 'loading' });
    setSession(
      await establishSession('Sign-in', async () => {
        await signInWithProvider(provider);
        return true;
      }),
    );
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authSignOut();
    } catch (e) {
      authLogger.error('Sign-out failed', e);
      return;
    }
    authLogger.info('Signed out');
    setSession({ status: 'signed-out' });
  }, []);

  return <SessionContext value={{ session, signIn, signOut }}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
