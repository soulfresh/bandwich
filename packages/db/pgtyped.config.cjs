// PgTyped: generate typed functions from the SQL in src/queries.
//
// Run through `./bw gen queries` (or `./bw db migrate`, which calls it after
// Kanel). PgTyped asks PostgreSQL to parse and describe each query; it never
// executes one. The output in src/generated is committed; `./bw test db`
// regenerates it from a freshly migrated database and fails on any
// difference.
//
// Environment (all optional; the defaults match docker-compose.yml, and the
// root .env is read first; variables already set in the shell win):
//   APPLICATION_PASSWORD, POSTGRES_DB, POSTGRES_PORT
//   PGTYPED_OUTPUT_PATH  where to write, default src/generated (the drift
//                        check points this at a temporary directory)
const fs = require('node:fs');
const path = require('node:path');

const rootEnv = path.resolve(__dirname, '../../.env');
if (fs.existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const env = process.env;

// PgTyped lets these override `db` below, so one left in the shell for
// another database would silently redirect it. It reads them after loading
// this file.
for (const name of [
  'DATABASE_URL',
  'PGURI',
  'PGHOST',
  'PGPORT',
  'PGUSER',
  'PGPASSWORD',
  'PGDATABASE',
]) {
  delete env[name];
}

module.exports = {
  srcDir: './src/queries',
  transforms: [
    {
      mode: 'sql',
      include: '**/*.sql',
      emitTemplate: `${env.PGTYPED_OUTPUT_PATH ?? 'src/generated'}/{{name}}.queries.ts`,
    },
  ],
  // Exit non-zero when a query does not match the schema. In watch mode only
  // print the error, so a half-written query does not stop the watcher.
  failOnError: !process.argv.some((arg) => arg === '--watch' || arg === '-w'),
  // Column names stay as they are in the database, like the Kanel types.
  camelCaseColumnNames: false,
  // Types PgTyped does not know. citext reads and writes as a string.
  typesOverrides: { citext: 'string' },
  // Connect as `application`, the role the API uses.
  db: {
    host: '127.0.0.1',
    port: Number(env.POSTGRES_PORT ?? '5432'),
    user: 'application',
    password: env.APPLICATION_PASSWORD ?? 'application',
    dbName: env.POSTGRES_DB ?? 'bandwich',
  },
};
