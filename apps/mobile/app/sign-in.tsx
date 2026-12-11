import { Text, View } from 'react-native';

export default function SignInScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <Text testID="sign-in-placeholder" className="text-foreground">
        Sign in
      </Text>
    </View>
  );
}
