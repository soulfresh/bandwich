const base = require('@bandwich/config-jest/node');

// *.db.test.ts files need a real PostgreSQL: see jest.db.config.cjs.
module.exports = {
  ...base,
  testPathIgnorePatterns: [...base.testPathIgnorePatterns, '\\.db\\.test\\.ts$'],
};
