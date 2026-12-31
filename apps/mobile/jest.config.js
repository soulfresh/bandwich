/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/', '/storybook-static/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native[^/]*|@react-native(-community)?|expo[^/]*|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|standard-navigation|@react-navigation/.*|nativewind|react-native-css-interop|@rn-primitives/.*|@bandwich/.*|hono)/)',
  ],
  clearMocks: true,
  setupFiles: ['<rootDir>/jest.setup.js'],
  // React Native modules are compiled on first render, inside the first test.
  // On CI, with no Jest cache, that alone can exceed the default 5 seconds.
  // Local runs keep the default so that slow tests stand out.
  testTimeout: process.env.CI ? 20_000 : 5_000,
};
