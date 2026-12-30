# @bandwich/db

This package is the boundary for the database layer and is **human-owned**
under the project `CLAUDE.md` mentor-mode rules. AI agents do not add schema,
migrations, SQL, roles, policies, indexes, fixtures, or database tests here
unless explicitly delegated for a specific task.

## Decided

- PostgreSQL 18 (`postgres:18` in `docker-compose.yml`, floating minor to
  mirror Cloud SQL's automatic minor updates). Decided 2026-12-11.
- expand/contract migrations
  - migrate to add the new structure
  - deploy code writing to new and old structures
  - migration to populate the new structure
  - deploy code reading from the new structure
  - migrate to remove the old structure
- forward only migrations
- take a backup before migrations run as part of the deploy
  - rollback means applying the backup (make an easy way to do this)
- migrations applied as a separate step in the deploy (ie. not on app start)
- application code deployed after migrations run in the deploy
- dbmate for migrations (forward only)
- Roles (2026-12-18, `docs/decisions/0002-database-roles.md`): groups
  `readonly` -> `write` -> `owner`; logins `application` (in `write`) and
  `migrator` (in `owner`, no inheritance, switches with `SET ROLE`). `owner`
  owns every object; default privileges are declared once for it.
- dbmate connects as `migrator` with `options=--role%3Downer` in the URL,
  so the session is `owner` before any DDL. The `-c role=owner` spelling
  breaks `pg_dump` (dbmate re-encodes the space as `+`).
- Everything lives in the `public` schema (2026-12-18). PostgreSQL 15+
  gives PUBLIC no CREATE there, which was the old reason to avoid it.
- Extensions are installed by migrations (2026-12-18, ADR 0002 amendment).
  `owner` holds CREATE on the database, which permits trusted extensions
  and schemas only.
- `schema.sql` is written only by a developer's `./bw db migrate` and is
  committed with the migration that changed it. The test harness fails if a
  fresh database built from the migrations differs from it.
- Database tests are pgTAP (2026-12-18); see below.
- Types are generated from the database with Kanel (2026-12-18), connecting
  as `application`, into `packages/types` (TypeScript plus Zod via
  kanel-zod). The output is committed and checked for drift like
  `schema.sql`. See `docs/TODO.md` step 3.
- Queries are `.sql` files in `src/queries`; PgTyped generates typed functions
  from them (2026-12-29). The package exports only hand-written wrappers. See
  Queries below.
- Query wrappers are tested with Jest against a throwaway PostgreSQL, rolled
  back after each test (2026-12-29); see Query tests below. pgTAP covers
  constraints, triggers, grants and RLS policies.
- Squawk's rules are our rules (2026-12-19). Every migration Squawk
  flags sets its own timeouts; see the conventions below.

## Open decisions (see docs/decisions/0001-hosting-platform.md and docs/TODO.md)

- Whether RLS-dependent queries need a narrower type than `Queryable`
- Connection pooling strategy for the Cloud SQL micro tier
- Role bootstrap on Cloud SQL and forward-only evolution of roles
- Connection-level tests (logins, `NOLOGIN` refusals) need a harness outside
  the database

## Conventions for migrations

- Timeouts: when Squawk asks for them, start the file with
  `SET LOCAL lock_timeout` and `SET LOCAL statement_timeout`, before any
  statement they protect, with values chosen for that migration. Squawk
  asks only for statements that lock existing objects, so a create-only
  migration gets no reminder. `SET LOCAL` lasts until
  the migration's transaction commits. It does nothing in a
  `transaction:false` file (still an open decision, see `docs/TODO.md`).
  A timeout rolls the migration back and the deploy halts; there are no
  retries yet.
- One migration per change, named `<timestamp>_<snake_case>.sql` by
  `./bw gen db migration <name>`. Forward only: the `-- migrate:down`
  marker stays but is empty.
- No `IF NOT EXISTS`, `OR REPLACE` or other guards. dbmate runs each file
  once in a transaction; a guard only hides a conflict.
- Extensions are created at the top of the first migration that needs them.
- Constraint and index names are PostgreSQL's defaults (`users_pkey`,
  `users_email_key`). Keywords and type names in uppercase, identifiers in
  lowercase.
- Every column gets a `COMMENT ON COLUMN`; Kanel surfaces them as JSDoc.
- Row triggers carry a sort-key prefix because PostgreSQL fires same-event
  triggers in name order: `_a_` to `_y_` for ordered steps,
  canonicalisation first, and `_zz_` for bookkeeping such as `updated_at`.
  Trigger names are per table; trigger functions are schema-wide, named
  with a verb (`normalize_email`, `set_updated_at`) and written against a
  column name so any table with that column can reuse them.
- `updated_at` is maintained by `set_updated_at()` behind a
  `WHEN (OLD.* IS DISTINCT FROM NEW.*)` guard, using `now()`, so every row
  touched in one transaction gets the same timestamp and a no-op update
  changes nothing.

## Migration lint (Squawk)

    pnpm --filter @bandwich/db lint   # also runs under `pnpm lint` and in CI

[Squawk](https://squawkhq.com/docs/rules) checks `migrations/*.sql` for DDL
that is unsafe on a live database: blocking index builds, missing timeouts,
column drops, type changes, and so on. The rule set lives in `.squawk.toml`
at the repo root, with a comment on every exclusion. lint-staged runs it on
staged migration files at commit time. For a one-off exception put
`-- squawk-ignore <rule>` on the line before the statement; for a
`transaction:false` migration add `-- squawk-disable-assume-in-transaction`
to the file so the transaction-only rules apply.

## Local Postgres

    ./bw db migrate   # start postgres if needed, apply pending migrations, write schema.sql,
                      # regenerate types and queries
    ./bw db status    # applied and pending migrations
    ./bw db psql      # psql as `application`; --user <role>, psql args after --
    ./bw db seed      # insert generated data (same data every run; see Seeding)
    ./bw db reset     # wipe the data volume (roles bootstrap reruns), migrate from scratch, seed;
                      # --no-seed to leave it empty
    ./bw dev api      # the above migrate, fill the auth emulator, then the API, client and db watchers
    ./bw gen db migration <snake_case_name>   # new empty migration file

Or by hand, from the repo root (`.env` is optional):

    docker compose up -d
    docker compose ps
    docker compose down -v # reset: wipes the data volume so init runs again

Migrations are never applied on container start. `schema.sql` is written
only by a developer's `migrate` and is committed alongside the migration
that changed it; the test harness and production run with the dump off.

`docker-entrypoint-initdb.d/init.sh` runs `sql/init.sql` once, on an empty
data volume, as the compose superuser, in a single transaction. It creates
the roles above and the database-level grants. Passwords come from
`MIGRATOR_PASSWORD` and `APPLICATION_PASSWORD` (defaults in
`docker-compose.yml`, overridable in the root `.env`). The script must stay
executable (`chmod +x`); Docker Desktop reports mounted files as executable
and then enforces the real mode.

Check the result as the superuser with `\du`, `\drg`, `\l`, `\dn+ public`:

    ./bw db psql --user bandwich

## Queries (PgTyped)

    ./bw gen queries           # regenerate src/generated from src/queries/*.sql
    ./bw gen queries --watch   # keep running and regenerate on change

To add a query:

1. Write it in `src/queries/<name>.sql` under a `/* @name QueryName */`
   comment, ending in a semicolon. `:param!` is required; `:param` also
   accepts null and undefined.
2. Run `./bw gen queries`, which writes `src/generated/<name>.queries.ts`.
   Commit it.
3. Write a wrapper beside it in `src/queries/<name>.ts` that takes a `Queryable` first and returns
   `@bandwich/types` types, and export it from `src/index.ts`.
4. Test the wrapper in `src/queries/<name>.db.test.ts`; see Query tests below.

Keep `.sql` file names unique even across subfolders: the generated files all
go into one folder.

PgTyped connects as `application` and only parses and describes each query, so
a query that generates may still be refused when it runs: privileges and RLS
are not checked. It returns ids as `string`, so the wrapper adds the brand.
Build returned objects field by field; casting a whole row (`row as Pick<Users,
...>`) hides a column the query does not select.

`db migrate`, `db reset` and `dev api` regenerate too. If a migration breaks a
query, they fail after the migration was applied: fix the query and run
`./bw gen queries`. PgTyped does not delete the output of a removed or renamed
`.sql` file; delete it by hand.

## Seeding (TypeScript)

    ./bw db seed                                # default count, seed 1: the same users every run
    ./bw db seed --user-count 100 --seed 42     # other counts and seeds

`./bw db seed` starts PostgreSQL, builds the packages the seed imports from
`dist` (`@bandwich/fixtures`, `@bandwich/types`), and runs
`pnpm --filter @bandwich/db seed`. It does not migrate. Without `--seed`
it uses seed 1, so the dev database gets the same users every time; the
script on its own (`pnpm --filter @bandwich/db seed`) is random unless
given `--seed`. A negative seed is written `--seed=-5`.

`seed/` is TypeScript run directly by Node 26 (type stripping, no build), with
the `pg` driver (2026-12-19). It connects as `application` to the dev
database (defaults match `docker-compose.yml`, the root `.env` overrides
them, `SEED_DATABASE_URL` replaces the whole connection string), builds
users with `@bandwich/fixtures`, and hands them to the insert functions.

- `index.ts`, `args.ts`, `connection.ts`: wiring, argument parsing and the
  connection string. AI-maintained, unit-tested with Jest.
- `plan-users.ts`: decides which users to seed, and `USER_SEED`, the
  knobs to tune (minimum count, combination warning).
  AI-maintained, unit-tested.
- `users.local.ts` (git-ignored): you, your band, anyone who should always
  exist, as partial users; the factory fills in unset fields. Copy
  `users.example.ts` to start. Dev seeding only: tests build their own
  data.

Users are seeded in three groups, in order:

1. Named users from `users.local.ts`.
2. One user per combination of null across the nullable `users` columns
   (`nullCombinations` in `@bandwich/fixtures`), read from the generated
   schema: a migration that makes a column `NOT NULL` removes its
   combinations once the types are regenerated.
3. Random filler, each nullable column null at its rate in `userProfile`
   (`@bandwich/fixtures`, beside the factories).

Without `--user-count` the count is groups 1 and 2, at least
`USER_SEED.minUsers`. `--user-count` sets the total; a smaller count drops
from the end (filler, then combinations, then named users) and warns.

- `users.ts`: **human-owned.** The insert path, its SQL, batching,
  transaction scope, and rerun behaviour.

Fixture emails are `first.last.N@example.com` with a per-process counter
`N`, so they never collide within a run. With `--seed`, a second run
produces the same emails again; what a rerun should do is the insert
path's decision.

### Signing in as a seeded user

`./bw db seed`, `./bw db reset` and `./bw dev api` end by running
`sync-auth.ts`, which imports every user with an `auth_id` into the Firebase
Auth emulator. `auth_id` becomes the Firebase uid; any fixed string works.
Users you signed up yourself are restored too, because the list comes from the
database.

`providers` on an entry in `users.local.ts` sets how that user signs in:
`['google']` (the default), `['apple']` or both. It is only used for the
emulator, is never written to the database, and needs an explicit `auth_id`.

- `auth-users.ts`, `sync-auth.ts`: AI-maintained; the first is unit-tested.
- `list-auth-users.ts`: the one query, delegated to AI on 2026-12-30.

## Query tests (Jest)

    ./bw test queries                          # every src/**/*.db.test.ts
    ./bw test queries queries/users --watch    # Jest arguments pass through

Jest matches a file argument against the whole path, ignoring case, so a bare
`users` also matches the `/Users/` in a macOS home directory.

These test the query wrappers against a real, migrated PostgreSQL. Plain
`pnpm test` skips `*.db.test.ts`, so it stays runnable without Docker.

    const runTest = setupDB((client) => insertUsers(client, [newUserFactory.build()]));

    it('...', () =>
      runTest(async (client, [user]) => {
        // call the wrapper with `client`
      }));

`setupDB` (`src/testing/setup-db.ts`) takes a function that inserts rows and
returns a `runTest`. Each `runTest` opens a connection and, in one
transaction, runs the seed as `owner`, runs the test as `application`, and
rolls back, so tests share no rows. The connection logs in as the superuser,
the only login that can switch to both roles; the comment on `setupDB` lists
what that and the rollback leave untested.

In watch mode one database serves the whole session. Restart the watcher
after changing a migration.

## Throwaway databases

`scripts/with-test-db.sh <suite> <command>` provides the database for both
suites: it starts `docker-compose.test.yml` under a Compose project unique to
the run (`bandwich-test-<suite>-<pid>`), applies the migrations, runs the command, and tears the
project down. Runs never share a database, so any of them can overlap, such as
a one-off run while a watcher is open. A run killed outright (`kill -9`) leaves
its container behind: find it with `docker compose ls` and remove it with
`docker compose -p <project> down`.

## Database tests (pgTAP)

    ./bw test db                        # every tests/*.sql, verbose
    ./bw test db roles                  # one file
    ./bw test db roles --match readonly # one test (regex on function names)
    PGTAP_USER=migrator ./bw test db    # connect as a different login

Tests run against a throwaway PostgreSQL, never the dev container.
`scripts/with-test-db.sh` starts `docker-compose.test.yml` under its own
Compose project on an empty tmpfs data directory, so `initdb` and
the role bootstrap run from scratch on every run and a broken `init.sql`
fails the suite (the container logs are printed). It then applies
`migrations/` with dbmate, connecting as `migrator` switched to `owner`
exactly as production will, so a failing migration fails the suite and every
migrated object is owned by `owner`. Next `scripts/test-pgtap.sh` dumps the migrated schema to a
temporary directory and diffs it against the committed `schema.sql`; a
difference fails the suite with the diff. It then runs Kanel on the host,
through the test container's ephemeral loopback port and as `application`,
into a temporary directory, and diffs the result against the committed
`packages/types/src/generated`; a difference fails the suite the same way
(this step needs `pnpm install`). The PgTyped output in `src/generated` is
checked the same way. All these checks run before pgTAP is
installed so pgTAP's objects never appear in the dump or the types. The migrations are
mounted read-only and the automatic dump is disabled, so a test run never
rewrites `schema.sql`. Finally it creates the `pgtap` extension, loads
`tests/_prelude.sql` and the test files with psql, runs `pg_prove
--runtests` once, and tears the project down whether or not the tests
passed. A run costs about two seconds on top of the tests.

Test files: `roles.sql`, `role_attributes.sql`, `database_grants.sql`,
`ownership.sql`, `isolation.sql` cover the role graph and grants;
`users_table.sql` covers the behaviour of the first migrated table. Each
test switches to the role it is about; the prelude starts every test as
`readonly`.

The test container is built from `docker/postgres-test/Dockerfile` at the repo root: stock `postgres:18`
plus the `postgresql-18-pgtap` and `pg_prove` packages from the PGDG
repository the image already uses. It runs with `lc_messages=C` so error
messages asserted with `throws_ok` are the untranslated English in the
server source. The dev container in `docker-compose.yml` stays stock and
has none of this. After changing the Dockerfile run
`docker compose -f docker-compose.test.yml build`.

`tests/` is mounted read-only at `/tests`, so paths given to the script are
container paths. The default connection is the Compose superuser; `PGTAP_USER`
overrides it.

The script is deliberately not wired to the Turbo `test` task, so `pnpm
test` stays runnable without Docker. CI runs it as its own job
(`db-tests` in `.github/workflows/ci.yml`) on every pull request.

Test files are human-owned and contain nothing but pgTAP xUnit functions:
each test is a `test_*` plpgsql function returning `SETOF TEXT`. There is no
transaction wrapper and no `runtests()` call in the files; the runner loads
them into the throwaway database and `pg_prove --runtests` runs every loaded
function in one pass. Each test runs in a subtransaction that is rolled back,
which reverts `SET ROLE` and any objects the test created, so tests never
clean up after themselves.

`tests/_prelude.sql` is loaded first and is not a test file (anything
starting with `_` is skipped). It defines `setup_role()`, which runtests()
calls before every test so each one starts as `readonly` and switches roles
explicitly. `tests/isolation.sql` proves that contract.

Function names are global across the suite: loading a second file that
defines an existing name fails. Prefix tests with the file name
(`test_roles_...`, `test_isolation_...`); runtests() runs them in name order.
