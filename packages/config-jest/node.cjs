/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  moduleFileExtensions: ['ts', 'js', 'cjs', 'mjs', 'json'],
  transform: {
    '^.+\\.(t|j)sx?$': [
      '@swc/jest',
      {
        jsc: { parser: { syntax: 'typescript', tsx: false }, target: 'es2022' },
        module: { type: 'commonjs' },
      },
    ],
  },
  // Ship ESM only:
  // - Hono 5
  // - Faker 10
  // - Commander 15
  // - jose
  // Transform them (and any other ESM-only dep) instead of ignoring node_modules.
  transformIgnorePatterns: ['/node_modules/(?!(hono|@hono|@faker-js|commander|jose)/)'],
  // Strip `.js` extensions that nodenext TS source uses in relative imports.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  clearMocks: true,
};
