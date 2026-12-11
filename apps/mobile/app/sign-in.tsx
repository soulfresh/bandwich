import { useCallback, useState } from 'react';
import { SignIn } from '@bandwich/ui';
import { getIdToken } from '@/auth';

export default function SignInScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const notYet = useCallback(async (provider: 'google' | 'apple') => {
    setLoading(true);
    setError(undefined);
    try {
      const token = await getIdToken();
      console.log(`[sign-in] ${provider} pressed; token=${token}`);
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <SignIn
      onGoogle={() => void notYet('google')}
      onApple={() => void notYet('apple')}
      loading={loading}
      error={error}
    />
  );
}
