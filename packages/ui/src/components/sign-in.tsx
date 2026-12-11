import { ActivityIndicator, View } from 'react-native';
import { Button } from './ui/button';
import { Text } from './ui/text';

export interface SignInProps {
  onGoogle: () => void;
  onApple: () => void;
  loading?: boolean;
  error?: string;
}

export function SignIn({ onGoogle, onApple, loading = false, error }: SignInProps) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text className="text-2xl font-semibold text-foreground">Bandwich</Text>
      <Text className="text-muted-foreground">Sign in to continue</Text>

      <View className="w-full max-w-sm gap-3 pt-4">
        <Button accessibilityLabel="Continue with Google" disabled={loading} onPress={onGoogle}>
          <Text>Continue with Google</Text>
        </Button>
        <Button
          variant="secondary"
          accessibilityLabel="Continue with Apple"
          disabled={loading}
          onPress={onApple}
        >
          <Text>Continue with Apple</Text>
        </Button>
      </View>

      {loading ? (
        <ActivityIndicator testID="sign-in-spinner" accessibilityLabel="Signing in" />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" className="text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
