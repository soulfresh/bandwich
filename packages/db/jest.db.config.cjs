const base = require('@bandwich/config-jest/node');

// Tests that query a real PostgreSQL. Run with `./bw test queries`, which
// provides the database.
module.exports = { ...base, testMatch: ['**/*.db.test.ts'] };
