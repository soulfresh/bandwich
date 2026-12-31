import { createLogger, isLogLevel } from '@bandwich/logger';
import { Platform } from 'react-native';

// Only Jest sets this. Expo passes on EXPO_PUBLIC_* variables alone.
const testLevel = process.env.LOG_LEVEL;

/**
 * The app's logger. It logs everything in every build, and anyone can open a
 * browser console, so never log credentials or a band's private content.
 */
export const logger = createLogger({
  level: isLogLevel(testLevel) ? testLevel : 'debug',
  format: 'pretty',
  // iOS and Android system logs show colour codes as text.
  colors: __DEV__ || Platform.OS === 'web',
});
