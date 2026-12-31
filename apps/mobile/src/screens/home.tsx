import { View } from 'react-native';
import { Button, Text } from '@bandwich/ui';
import { useSession } from '@/services/auth/session';

/** Placeholder until there is something to show a signed-in user. */
export default function HomeScreen() {
  const { session, signOut } = useSession();
  if (session.status !== 'signed-in') return null;

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text className="text-2xl font-semibold text-foreground">Signed in</Text>
      <Text className="text-muted-foreground">User ID: {session.userId}</Text>
      <Button variant="secondary" accessibilityLabel="Sign out" onPress={() => void signOut()}>
        <Text>Sign out</Text>
      </Button>
    </View>
  );
}
