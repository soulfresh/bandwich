/**
 * The seed connects as `application`, the role the API uses (decided
 * 2026-12-19), so it can only write what the API can write.
 *
 * Defaults match docker-compose.yml. index.ts loads the root .env first, so
 * overrides there apply; variables already set in the shell win.
 * SEED_DATABASE_URL replaces the whole connection string.
 */
export function seedConnectionString(env: Record<string, string | undefined>): string {
  if (env.SEED_DATABASE_URL) return env.SEED_DATABASE_URL;
  const password = encodeURIComponent(env.APPLICATION_PASSWORD ?? 'application');
  const port = env.POSTGRES_PORT ?? '5432';
  const db = env.POSTGRES_DB ?? 'bandwich';
  return `postgres://application:${password}@127.0.0.1:${port}/${db}`;
}
