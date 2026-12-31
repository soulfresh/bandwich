import { createContext } from 'react';
import type { Provider } from '@/services/auth';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; error?: string }
  | { status: 'signed-in'; userId: string };

interface SessionActions {
  signIn: (provider: Provider) => Promise<void>;
  signOut: () => Promise<void>;
}

/**
 * In its own file, with only type imports from the app, so that Fast Refresh does not
 * recreate it. A new context would not match the provider already on screen,
 * and `useSession` would throw.
 */
export const SessionContext = createContext<(SessionActions & { session: SessionState }) | null>(
  null,
);
