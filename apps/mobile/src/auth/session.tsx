import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@bandwich/api-client';
import { api } from '@/api';
import {
  hasSignedInUser,
  isSignInCancelled,
  isSignInSupported,
  signInWithProvider,
  signOut as authSignOut,
  type Provider,
} from '@/auth';
import { logger } from '@/logger';

type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; error?: string }
  | { status: 'signed-in'; userId: string };

interface SessionActions {
  signIn: (provider: Provider) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<(SessionActions & { session: SessionState }) | null>(null);

function errorMessage(error: unknown): string | undefined {
  if (isSignInCancelled(error)) return undefined;
  if (error instanceof ApiError && error.code === 'account_not_found') {
    return 'No Bandwich account for this user.';
  }
  logger.warn('Sign-in failed', error);
  return 'Could not sign in. Try again.';
}

/** Run a Firebase step that resolves to whether there is a user, then log in to the API. */
async function establishSession(hasUser: () => Promise<boolean>): Promise<SessionState> {
  try {
    if (!(await hasUser())) return { status: 'signed-out' };
    const { userId } = await api.login();
    return { status: 'signed-in', userId };
  } catch (e) {
    return { status: 'signed-out', error: errorMessage(e) };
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
    void establishSession(async () => isSignInSupported() && (await hasSignedInUser())).then(
      setSession,
    );
  }, []);

  const signIn = useCallback(async (provider: Provider) => {
    setSession({ status: 'loading' });
    setSession(
      await establishSession(async () => {
        await signInWithProvider(provider);
        return true;
      }),
    );
  }, []);

  const signOut = useCallback(async () => {
    await authSignOut();
    setSession({ status: 'signed-out' });
  }, []);

  return <SessionContext value={{ session, signIn, signOut }}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
