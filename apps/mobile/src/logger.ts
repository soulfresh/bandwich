import { createLogger, isLogLevel } from '@bandwich/logger';
import { Platform } from 'react-native';

// Only Jest sets this. Expo passes on EXPO_PUBLIC_* variables alone.
const testLevel = process.env.LOG_LEVEL;

/** Indented JSON, which would otherwise drop fields that are undefined. */
const inspect = (value: object) =>
  JSON.stringify(value, (_key, field: unknown) => (field === undefined ? '[undefined]' : field), 2);

/**
 * The app's logger. It logs everything in every build, and anyone can open a
 * browser console, so never log credentials or a band's private content.
 */
export const logger = createLogger({
  level: isLogLevel(testLevel) ? testLevel : 'debug',
  format: 'pretty',
  // iOS and Android system logs show colour codes as text.
  colors: __DEV__ || Platform.OS === 'web',
  // Metro and the system logs garble a line of several values, so iOS and
  // Android log text. A browser console shows objects that can be expanded.
  inspect: Platform.OS === 'web' ? undefined : inspect,
});
