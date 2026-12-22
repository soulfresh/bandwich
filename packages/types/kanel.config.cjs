// Kanel: generate TypeScript types and Zod schemas from the database.
//
// Run through `./bw gen types` (or `./bw db migrate`, which calls it after
// refreshing schema.sql). The output in src/generated is committed; the
// db-tests CI job regenerates it from a freshly migrated database and fails
// on any difference.
//
// Environment (all optional; the defaults match docker-compose.yml, and the
// root .env is read first so overrides there apply here too; variables
// already set in the shell win over the file):
//   KANEL_DATABASE_URL  full connection string, overrides everything below
//   APPLICATION_PASSWORD, POSTGRES_DB, POSTGRES_PORT
//   KANEL_OUTPUT_PATH   where to write, default src/generated (the drift
//                       check points this at a temporary directory)
const fs = require('node:fs');
const path = require('node:path');
const prettier = require('prettier');
const { makePgTsGenerator, generateIndexFile, markAsGenerated } = require('kanel');
const { makeGenerateZodSchemas } = require('kanel-zod');

const rootEnv = path.resolve(__dirname, '../../.env');
if (fs.existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const env = process.env;

// Connect as `application`, the role the API uses, so the types describe what
// the API can see. extract-pg-schema reads information_schema, which hides
// objects the connecting role has no privilege on.
const connection =
  env.KANEL_DATABASE_URL ??
  `postgres://application:${encodeURIComponent(env.APPLICATION_PASSWORD ?? 'application')}` +
    `@127.0.0.1:${env.POSTGRES_PORT ?? '5432'}/${env.POSTGRES_DB ?? 'bandwich'}`;

// Types Kanel does not know. citext is an extension type; it reads and writes
// as a string.
const customTypeMap = { 'public.citext': 'string' };
const zodTypeMap = { 'public.citext': 'z.string()' };

// Kanel's own formatWithPrettier ignores .prettierrc and swallows errors.
// Resolve the repo config from this directory rather than the output path,
// so a run into a temporary directory (the drift check) formats identically.
/** @type {import('kanel').PostRenderHook} */
const formatWithRepoPrettier = async (filePath, lines) => {
  if (!filePath.endsWith('.ts')) return lines;
  const options = await prettier.resolveConfig(path.join(__dirname, 'src/index.ts'));
  const formatted = await prettier.format(lines.join('\n'), { ...options, parser: 'typescript' });
  return formatted.split('\n');
};

/** @type {import('kanel').ConfigV4} */
module.exports = {
  connection,
  schemaNames: ['public'],
  // dbmate's bookkeeping table is not application data. Functions are left
  // out: today they are trigger functions and citext's own operators, none of
  // which the application calls. Revisit if a function becomes an API.
  filter: (pgType) =>
    pgType.name !== 'schema_migrations' &&
    pgType.kind !== 'function' &&
    pgType.kind !== 'procedure',
  outputPath: env.KANEL_OUTPUT_PATH ?? path.join(__dirname, 'src/generated'),
  preDeleteOutputFolder: true,
  // Relative imports end in .js for nodenext consumers.
  typescriptConfig: { enumStyle: 'literal-union', tsModuleFormat: 'esm' },
  generators: [
    makePgTsGenerator({
      customTypeMap,
      preRenderHooks: [makeGenerateZodSchemas({ zodTypeMap, castToSchema: true })],
    }),
  ],
  preRenderHooks: [generateIndexFile],
  postRenderHooks: [markAsGenerated, formatWithRepoPrettier],
};
