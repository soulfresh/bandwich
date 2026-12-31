import { SignIn } from '@bandwich/ui';
import { isSignInSupported } from '@/services/auth';
import { useSession } from '@/services/auth/session';

export default function SignInScreen() {
  const { session, signIn } = useSession();
  // Before the session is known, so the static web export and the first client
  // render agree, this is `loading` everywhere.
  const unsupported = session.status !== 'loading' && !isSignInSupported();

  return (
    <SignIn
      onGoogle={() => void signIn('google')}
      onApple={() => void signIn('apple')}
      loading={session.status === 'loading'}
      error={session.status === 'signed-out' ? session.error : undefined}
      disabled={unsupported}
      notice={unsupported ? 'Sign-in is only available on the web for now.' : undefined}
    />
  );
}
