/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/', '/storybook-static/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native[^/]*|@react-native(-community)?|expo[^/]*|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|standard-navigation|@react-navigation/.*|nativewind|react-native-css-interop|@rn-primitives/.*|@bandwich/.*)/)',
  ],
  clearMocks: true,
};
