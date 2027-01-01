const preset = require('jest-expo/jest-preset');

// Keep Node's fetch in tests. jest-expo would replace it with Expo's, which needs
// native code and which MSW cannot intercept.
process.env.EXPO_PUBLIC_USE_RN_FETCH = '1';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/', '/storybook-static/'],
  // The preset does not transform .mjs files, which a dependency of MSW ships.
  transform: { '\\.mjs$': preset.transform['\\.[jt]sx?$'] },
  // Packages to transform. After hono: Faker, then MSW and what it imports.
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native[^/]*|@react-native(-community)?|expo[^/]*|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|standard-navigation|@react-navigation/.*|nativewind|react-native-css-interop|@rn-primitives/.*|@bandwich/.*|hono|@faker-js|msw|@mswjs|@msw|@open-draft|rettime|until-async|cookie)/)',
  ],
  // renderRouter() turns on fake timers. Node's fetch needs these to finish a request.
  fakeTimers: { doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'queueMicrotask'] },
  clearMocks: true,
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup-after-env.ts'],
  // React Native modules are compiled on first render, inside the first test.
  // On CI, with no Jest cache, that alone can exceed the default 5 seconds.
  // Local runs keep the default so that slow tests stand out.
  testTimeout: process.env.CI ? 20_000 : 5_000,
};
