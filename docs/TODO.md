# TODO: from no database to a working API

Goal: a local PostgreSQL with one migrated table, an application role that
can read it but cannot change its shape, generated types, seeded data, and
one API endpoint that returns rows through an agreed data-access interface.
Firebase Auth is deliberately out of scope for this milestone; see "Next
milestones" for why and what it unblocks.

Each step lists the decisions to make, the things to learn, who builds what,
and what "done" looks like. Human-owned items follow the mentor-mode rules in
`CLAUDE.md`. "AI" items can be delegated once the decisions above them exist.

Decisions worth keeping go in `docs/decisions/`.

## 0. PostgreSQL version and local container (done 2026-12-11)

- [x] PostgreSQL 18, floating minor, pinned in `docker-compose.yml`
- [x] `docker compose up` works without a root `.env`
- [x] Amend `docs/decisions/0001-hosting-platform.md` to record the decision

## 1. Migration tool and the first migration (done 2026-12-18)

Carried forward: recovery mechanics, the `transaction:false` rule, squawk.

### Decide (human)

- [x] dbmate (2026-12-14). Not tied to an ORM, plain SQL files suit the raw-SQL
  approach, simple enough to not warrant further tool research. Revisit only if
  it blocks something concrete, such as concurrent-run safety (see parking lot).
- [x] Forward-only (2026-12-14, also in ADR 0001). Down scripts cannot recover
  destroyed data and are rarely tested. Local rollback is reset and reseed.
  Production relies on expand/contract so the application can be rolled back
  without touching the schema; a pre-deploy snapshot is the recovery path for a
  migration that fails, not a general undo, since restoring it discards every
  write since it was taken.
- [x] Transactions on by default, with `transaction:false` per file when needed
- [x] Migrations live in `packages/db/migrations`. `schema.sql` is committed so
  the current shape is readable without running anything. CI migrates a fresh
  container, dumps, and fails on a diff. Pin the `pg_dump` client to 18
  locally and in CI, since dump formatting varies by client version.
- [x] The users table model: what is the primary key, what is unique, how a row
  will relate to an external identity (Firebase uid) later without a rewrite.
  Email: case handling, mutability.
  - id: uuid primary key, database-generated with `uuidv7()` (opaque in URLs,
    time-ordered for index locality; leaks creation time, accepted). Client-
    supplied ids can be added later without a schema change.
  - first name: string not null
  - last name: string nullable
  - email: `citext`, non-null, unique, stored lowercase (2026-12-18).
    `citext` makes every comparison case-insensitive at the column, so no
    caller (human or AI-generated) has to remember to `lower()` a lookup; a
    `BEFORE INSERT OR UPDATE` trigger canonicalises the stored value so
    reads, exports and external systems see one form. Rejected: plain
    `text` + trigger (read side depends on every query remembering), a
    nondeterministic ICU collation (no extension and plain `text` for
    Kanel, but an unfamiliar object with ICU version tracking; revisit if
    `citext` becomes a problem). Costs accepted: an extension to install
    (`owner` lacks CREATE on the database, so decide bootstrap vs grant),
    an ownership-sweep exclusion for extension-owned objects, a custom type
    for Kanel. `citext` is on the Cloud SQL allowlist.
  - auth_id: string unique nullable (null = invited)
  - setting `auth_id` for invited users should use an `auth_id IS NULL`
    condition along with Read Committed isolation level.
- [x] Which role runs this migration (2026-12-18, see ADR 0002). dbmate logs
  in as `migrator` and the session switches to `owner`, so every object is
  owned by `owner` and the `FOR ROLE owner` default privileges fire.
- [x] Schema: `public` (2026-12-18). PostgreSQL 15+ removed PUBLIC's CREATE
  on `public`, which was the reason for the old "always use your own schema"
  advice; `init.sql` grants CREATE to `owner` alone and the tests assert it.
  A dedicated schema would keep extension objects out of the ownership sweep
  and drop the PUBLIC USAGE leftover, at the cost of a `search_path` setting
  and per-schema grants to maintain. Not worth it for one application with
  no second namespace in sight. `ALTER TABLE ... SET SCHEMA` plus redoing
  the grants is the path if that changes.
- [x] dbmate connects as `migrator` with `options=--role%3Downer` (2026-12-18).
  Verified: `current_user=owner, session_user=migrator` through libpq, and
  `schema_migrations` and `users` are owned by `owner` after `migrate`.
  Finding: the `-c role=owner` spelling works for the Go driver but breaks
  `pg_dump`, because dbmate re-encodes the URL's space as `+` and libpq
  reports an unrecognized parameter `+role`. The server accepts the
  space-free `--name=value` form for startup options, so that is what both
  Compose files use. The `ALTER ROLE migrator SET role = owner` fallback was
  not needed.
- [x] Local workflow (2026-12-18): `./bw db migrate|status|reset` wrap dbmate
  in the Compose tools profile; `./bw dev api` starts postgres, migrates,
  then runs the API. Migrations are never run on container start: that
  couples two lifecycles the deploy keeps separate, applies half-written
  files on unrelated restarts, and churns `schema.sql` from a process
  nobody invoked. `schema.sql` is written only by a developer's `migrate`
  and lands in the same commit as the migration; the harness and
  production run with the dump off.

### Learn

- dbmate: `up`, `status`, `dump`, the `schema_migrations` table, the `--
  migrate:up` / `-- migrate:down` markers, `transaction:false`.
- PostgreSQL docs: `CREATE TABLE`, identity columns vs `uuid`, `UNIQUE`
  constraints, `citext` vs lower-case expression indexes.
- Search terms: "dbmate schema.sql", "forward-only migrations", "postgres email
  uniqueness case insensitive".

### Build

- [x] AI (2026-12-18): dbmate runs from the Compose `tools` profile, wrapped by
  `./bw db migrate|status|reset`, `./bw dev api` and `./bw gen db migration`.
  No `DATABASE_URL` in `.env`; the Compose default is the only copy.
- [x] AI (2026-12-18): drift check inside the pgTAP harness, so it runs
  locally with `./bw test db` and in CI's `db-tests` job: migrate a fresh
  container, dump before pgTAP is installed, diff against the committed
  `schema.sql`, fail with the diff. The dump has no owners or grants
  (`--no-owner --no-privileges`), so ownership stays the sweep's job.
- [x] AI (2026-12-18): squawk lints `migrations/*.sql` as the db package's
  `lint` script (so under `turbo run lint` locally and in CI) and on staged
  migrations via lint-staged. Config in `.squawk.toml`. Its own parser
  already covers PostgreSQL 18 and 19 grammar (checked 2026-12-18).
- [x] Human (2026-12-19): migration timeouts. Squawk's rules are our rules:
  if squawk warns, the migration changes (or carries a commented
  `-- squawk-ignore`). Migrations set `SET LOCAL lock_timeout` and
  `SET LOCAL statement_timeout` at the top of the file, per migration, so
  each value is chosen deliberately and squawk flags a missing one. The users
  migration uses 50ms and 500ms: no load to contend with. A timed-out
  migration rolls back and halts the deploy; retries come later (parking
  lot). Found while testing squawk:
  - The timeout rules fire only on statements that lock existing objects; a
    migration that only creates new objects gets no reminder.
  - `SET LOCAL` outside a transaction (a `transaction:false` file) is a no-op
    with a warning, and squawk still accepts it. Those files need another
    form; part of the open `transaction:false` rule in step 1.
  - `statement_timeout` bounds each statement, but locks are held until
    commit, so a multi-statement migration can hold locks for the sum.
    `transaction_timeout` (PostgreSQL 17+) is unexplored (parking lot).
- [x] Human (2026-12-18): `migrations/20261218215327_create_users.sql`.

### Done when

- [x] `./bw db migrate` against a fresh container creates the table and
  `schema.sql` reflects it (verified by `./bw db reset`).
- [x] Running it twice is a no-op.

## 2. Roles, bootstrap, and the first database tests

### Decide (human)

- [x] The role list (2026-12-18, ADR 0002). Groups `readonly` -> `write` ->
  `owner`, each a member of the one before. Logins: `application` in `write`;
  `migrator` in `owner` with `INHERIT FALSE, SET TRUE` plus a direct CONNECT,
  so it can log in and do nothing until it switches. `owner` owns every
  object. Personal roles are deferred: the roster (names and memberships) is
  the same everywhere and can be committed; only the credential differs per
  environment. IAM database authentication is the candidate on Cloud SQL.
- [x] Where role definitions live, locally (2026-12-18).
  `packages/db/docker-entrypoint-initdb.d/init.sh` runs `sql/init.sql` once,
  as the compose superuser, on an empty data volume, with `ON_ERROR_STOP` and
  `--single-transaction` so a failure leaves nothing behind. Passwords and the
  database name arrive as psql variables (`:'name'` for literals, `:"name"`
  for identifiers). Reset with `docker compose down -v`. The script must be
  executable on the host: Docker Desktop reports every mounted file as
  executable to the entrypoint's `-x` test, then enforces the real mode.
- [x] How the app role gets privileges on tables created by future migrations
  (2026-12-18). `ALTER DEFAULT PRIVILEGES FOR ROLE owner`. These apply only to
  objects whose creating role is `owner`, not its members, which is why the
  session must switch before DDL. Verified by hand: a table created after
  `SET ROLE owner` is readable and writable by `application` with no grant.
- [x] Local and production use the same role graph (2026-12-18). Only the
  authentication method differs: passwords locally, IAM as the candidate on
  Cloud SQL. Nobody runs IAM locally; the Auth Proxy with personal Google
  credentials is how a laptop reaches stage.
- [x] Extensions are installed by migrations (2026-12-18). `owner` gets
  CREATE on the database, which permits creating schemas and installing
  trusted extensions and nothing else. `citext` (and `moddatetime`, if ever
  used) are trusted. Why: extension lifecycle then lives in migration history,
  `schema.sql` and `migrations/` agree, and a fresh database is reproducible
  from `init.sql` plus `migrations/` alone. Rejected: installing from the
  run-once bootstrap as superuser, which hides the dependency from
  `schema.sql` and forces the forward-only-roles mechanism the first time a
  second extension is needed. Facts: a trusted extension's objects are owned
  by the bootstrap superuser regardless of who installs it, so the right
  assertion is that `pg_extension` lists it, not who owns its functions.
  One assumption is verified on staging (step 7). Tests to write first:
  `application`, `write`, `readonly` cannot `CREATE EXTENSION`; `owner`
  can; after migrations `pg_extension` lists `citext`.
- [x] Least-privilege leftovers, decided to leave for now and assert in tests:
  PUBLIC keeps USAGE on the `public` schema (`=U` in `\dn+`); PUBLIC keeps
  CONNECT on the `postgres` and `template1` databases (tools such as `dbmate
  create`, `createdb`, and the Terraform provider connect to `postgres`, and
  Cloud SQL will not let you remove it). TEMPORARY is granted to `write`, not
  `readonly`.
- [x] The test harness (2026-12-18): pgTAP, run by `pg_prove --runtests`
  inside a throwaway container built from `docker/postgres-test/Dockerfile`
  (`docker-compose.test.yml`, `scripts/test-pgtap.sh`, `./bw test db`). Tests are
  `test_*` functions in `tests/*.sql`; the prelude starts every test as
  `readonly` and each test switches to the role it is about. Connection
  facts (can a login authenticate) are still untested and would need a
  harness outside the database; see below.
  - Each assertion names the role it runs as. Anything about who may read or
    write runs as a non-owner; schema-shape tests can run as `migrator`.
  - Discriminator found while testing by hand: catalog facts and `SET ROLE`
    denials are natural in SQL inside the database (pgTAP has owner,
    privilege, and membership assertions); connection facts (can `migrator`
    log in, does PUBLIC have CONNECT, does a password work) can only be tested
    from outside by opening connections as each role (Jest + `pg`).
  - Experiment: write three of the facts below both ways, note what was
    awkward, then put the old `FOR ROLE migrator` line back and confirm both
    versions go red. A test that has never failed has proven nothing.
  - pgTAP needs `CREATE EXTENSION` in the container (init script candidate).
    `down -v` takes seconds; note how long a run takes as the suite grows.
- [x] The role tests (2026-12-18). Checked items are implemented in
  `tests/*.sql` and red-checked; unchecked items are verified by hand only
  or need a connection-level harness.

  Schema changes
  - [x] `application` cannot create a table. `migrator` cannot either without
    switching (red-checked with `INHERIT TRUE`). `readonly` and `write`
    cannot. `owner` can.
  - [x] `application` cannot `SET ROLE owner` (2026-12-29). Needs
    `SET SESSION AUTHORIZATION`: the session user decides who may switch.
  - [x] `migrator` can `SET ROLE owner` and `SET ROLE readonly`.
  - [x] A table `migrator` creates after `SET ROLE owner` is owned by `owner`;
    after `RESET ROLE` it cannot create one at all, so a session that was
    never switched fails instead of leaving a table with the wrong owner
    (2026-12-29).

  Default privileges
  - [x] A table created after the roles exist is readable and writable by
    `application` with no grant in the migration. Fails against the first
    version of the roles file; the most valuable test in the set. Tested for
    `application` and `write`; red-checked against `FOR ROLE migrator`.
  - [x] The same table is readable and not writable by `readonly`.
  - [x] A sequence created after the roles exist: `readonly` can `currval`, cannot
    `nextval`; `write` can `nextval` and `setval`. The test found `readonly`
    could `nextval` (USAGE permits it); `init.sql` now grants SELECT only.
  - [x] `schema_migrations` is owned by `owner` after the first migrate.
    (the ownership sweep covers it now that the harness runs migrations;
    also confirmed by hand on the dev container after `./bw db reset`)

  Ownership
  - [x] Every table in `public` is owned by `owner`. (`tests/ownership.sql`;
    sees `users` and `schema_migrations` now that the harness migrates;
    pgTAP's own relations excluded)
  - [x] Every sequence in `public` is owned by `owner`.

  Connecting
  - [x] PUBLIC has no CONNECT on the application database. (catalog check,
    `tests/database_grants.sql`)
  - `application` and `migrator` can log in with their passwords. (unchecked)
  - `readonly`, `write`, and `owner` cannot log in. (unchecked as a
    connection; the catalog says only `application` and `migrator` have
    LOGIN, `tests/role_attributes.sql`)
  - [x] PUBLIC still has CONNECT on `postgres` and `template1`, by decision.

  Role attributes
  - [x] No role except the bootstrap superuser has BYPASSRLS, SUPERUSER,
    CREATEROLE, or CREATEDB.
  - [x] `migrator` holds no privileges of its own: a plain `SELECT` on an existing
    table fails before `SET ROLE`.

  Database and schema level
  - [x] `readonly` cannot create a temp table; `write` can.
  - [x] PUBLIC keeps USAGE on `public`, by decision; only `owner` (and the
    schema owner `pg_database_owner`) has CREATE.
  - [x] CREATE on the database is held by `owner` and the bootstrap superuser
    only; `application`, `write`, `readonly`, `migrator` cannot
    `CREATE EXTENSION`; `owner` can install a trusted one.
    (`tests/database_grants.sql`; red-checked by revoking from `owner` and
    by granting to `write`)

  Users table (`tests/users_table.sql`, run as `write`)
  - [x] `citext` is installed by the migrations.
  - [x] Email is stored trimmed and lowercased on insert and on update;
    uniqueness is case-insensitive and survives surrounding whitespace.
  - [x] `updated_at` moves on a real change, stays put on a no-op update and
    on an email update that normalises to the stored value (proves trigger
    order `_a_` before `_zz_`).
  - [x] `created_at = updated_at` on a fresh row; many rows with NULL
    `auth_id` coexist; non-null `auth_id` is unique; `ORDER BY id` is
    insertion order.
  - [x] `normalize_email()` and `set_updated_at()` work on a scratch table,
    so they are reusable by column name. Red-checked by disabling the
    trigger and by flipping trigger order.

  Bootstrap
  - Running the init SQL a second time against the same cluster fails on the
    first `CREATE ROLE` and changes nothing, because it is one transaction.
    (unchecked; documents the run-once contract until the split happens)

### Learn

- PostgreSQL docs: `CREATE ROLE`, `GRANT`, `ALTER DEFAULT PRIVILEGES`, ownership and what owners can do regardless of grants, `NOLOGIN`, `BYPASSRLS`, `FORCE ROW LEVEL SECURITY` (for later, but understand now why owners bypass RLS).
- Testing: pgTAP, Testcontainers, disposable databases per test run.
- psql: `\du`, `\drg` (memberships moved here in 16), `\l`, `\dn+`, `\dp`,
  `\ddp`, `\c db role`, `\conninfo`; start with `-E` to see the catalog
  query behind each. Access lists read `grantee=privs/grantor`; an empty
  grantee is PUBLIC.
- Search terms: "postgres table owner bypass row level security", "alter default privileges for role", "pgTAP tutorial".

### Build

- [x] AI (2026-12-18): disposable-database plumbing (`docker-compose.test.yml`,
  `scripts/test-pgtap.sh`, pgTAP image, CI `db-tests` job, migrate and drift steps).
- [x] Human (2026-12-18): role definitions, bootstrap, role tests. Users table
  tests delegated and reviewed.

### Done when

- [x] Tests prove the app role cannot change schema and can use a newly
  migrated table.
- [ ] You can explain who owns the users table and why that matters for RLS.

## 3. Generated types with Kanel

### Decide (human)

- [x] Where generated output lives (2026-12-18): `packages/types`
  (`@bandwich/types`), a package with no database dependencies so any
  package can import it. `src/generated` is committed and rewritten by
  `./bw db migrate`, `./bw db reset`, `./bw dev api` and `./bw gen types`,
  so it changes in the same commit as `schema.sql`. Drift fails
  `./bw test db` and CI's `db-tests` job, which regenerate from a fresh
  database and diff.
- [x] Which role Kanel connects as (2026-12-18): `application`, so the types
  describe what the API can see. extract-pg-schema reads
  `information_schema`, which hides objects the role has no privilege on:
  a grant or RLS change can change the types, and the drift check will show
  it.
- [x] Generate `kanel-zod` schemas alongside the types (2026-12-18).
- [ ] How the `kanel-zod` schemas relate to `packages/api-client`, which is
  currently the single API contract: the source of the API's Zod schemas, or
  a database-only artifact (for example, validating data before it reaches
  the database). Notes: they are cast to `z.Schema<T>` (Kanel's
  `castToSchema` default), which keeps branded ids but loses `.pick()` and
  `.extend()`; timestamps are `z.date()`, the `pg` driver's shape, not JSON's.

### Learn

- Kanel config, `extract-pg-schema`, how it maps Postgres types to TypeScript, enum and domain handling.

### Build

- [x] AI (2026-12-18): `packages/types/kanel.config.cjs` (citext maps to
  string; `schema_migrations` and functions are skipped; formatted with the
  repo's Prettier config), `./bw gen types`, regeneration after every local
  migrate, and the drift check in `scripts/test-pgtap.sh`. The test database
  publishes Postgres on an ephemeral loopback port so Kanel can reach it
  from the host without colliding with the dev container; CI's `db-tests`
  job installs Node dependencies for it.

### Done when

- [x] `./bw gen types` produces a `Users` type that matches the migrated
  table, and CI fails if the output is stale (red-checked 2026-12-18 by
  hand-editing a generated file).

## 4. Seed data and factories

### Decide (human)

- [ ] What valid user data looks like (the invariants a factory must respect).
  - What are the invariants?
- [x] Deterministic fixtures for tests vs volume generation for performance
  experiments: same tool or two?
  - One factory with `--seed` for repeatable data and `--user-count` for volume
- [x] Where seeds run: a dbmate-adjacent script, a `packages/db` export
  (`@bandwich/db/seed`), or part of the test harness. Which role runs them.
  - `bw db seed` generates and inserts seeds
  - Run as application so seeds only sees what application can see and modify
- [x] Whether `zod-fixture` fits (check it supports the current Zod major), or a
  hand-written factory is simpler.
  - Fishery and Faker
- [x] Packaging: a separate package or an export subpath such as
  `@bandwich/db/mocks`.
  - separate `@bandwich/fixtures` package

### Build

- AI: factory and seed harness, once the invariants are stated.
- [x] AI (2026-12-19): `@bandwich/fixtures` (Fishery + Faker), TypeScript and
  `pg` in `packages/db`, `seed/` wiring, `./bw db seed [--user-count N]
  [--seed N]` with a fixed default seed so dev data is the same every run.
- [x] Human: `insertUsers` in `packages/db/seed/users.ts`, including what a
  second seed run into a non-empty database does.
- [x] AI (2026-12-22), after `insertUsers` exists: `./bw db reset` seeds by default (as
  Rails `db:reset` and Prisma `migrate reset` do) with `--no-seed` to skip.
  Deferred so reset does not fail at its last step against the stub.

### Done when

- A fresh container can be migrated and seeded with one command, repeatably.

## 5. Data-access interface and a scaffold API endpoint

### Decide (human)

- [x] The shape of the data-access interface in `packages/db` that handlers
  call (2026-12-29). SQL lives in `.sql` files, PgTyped generates
  typed functions from them, and only hand-written wrappers are exported,
  taking the connection first (`getUserIdForAuthId(client, authId)`). PgTyped
  is active again (2.6.0, December 2026). The wrappers are tested with Jest
  against a throwaway PostgreSQL, each test in a transaction that seeds as
  `owner`, runs as `application` and rolls back (`./bw test queries`); pgTAP
  keeps constraints, triggers, grants and RLS policies.
- [x] Human (2026-12-29): `packages/db/src/queries/users.db.test.ts` for
  `getUserIdForAuthId`, replacing the fake-client tests.
- [ ] Before the first query that relies on RLS: should such queries require a
  narrower connection type than `Queryable`? `Queryable` also accepts the
  `Pool`, so a query that needs `auth.user_id` could run outside the
  transaction that sets it and still compile. `PoolClient` alone does not
  prove a transaction is open or the user id is set.
- [x] Connection configuration, locally: pool settings (max, connection and
  idle timeouts) read from environment variables with small local defaults,
  and how the API gets its credentials from the dev container. Production
  values are measured in step 7.
- [x] Error handling at the boundary: what a database error becomes in the API's
  error envelope (2026-12-29). Not built yet; see Build.
  - Errors a caller can act on, such as a duplicate email, are handled by the
    route handler that expects them. It rethrows anything else.
  - Everything else is handled in `onError`: database unavailable is a 503,
    a deadlock or serialization failure that survives its retry is a 503, and
    the rest (bad SQL, permission denied, an unexpected constraint) stay a 500.
  - `withTransaction` retries a deadlock (`40P01`) or serialization failure
    (`40001`) exactly once, after a short random delay (20-100 ms). No need to
    wait out `deadlock_timeout`: it is how long PostgreSQL waits before
    checking for a deadlock, and by the time the error arrives the transaction
    is cancelled and its locks are released. `40001` should not occur under
    Read Committed; revisit the single retry if the isolation level changes.
  - A connection lost during `COMMIT` is never retried automatically: the write
    may have been saved. See "Make creating a band safe to retry" below.
- [ ] Mark the users-list endpoint as a scaffold to be removed or restricted
  when membership and auth land. It leaks every user by design.
- [ ] In addition to auth, how do we do email verification before signup
  completes?

### Learn

- `pg` pool behaviour: checkout and release, what happens when the pool is
  exhausted, idle connections.
- Search terms: "node-postgres pool checkout release", "postgres connection
  count vs throughput".

### Build

- Human: the interface and its first query.
- [x] /auth/login response schema and tests
- [x] auth middleware with hardcoded `authId` and `email`
- [x] query function (function that creates our transaction and passes it to a
  callback) and tests (`withTransaction`, and `c.var.transaction` from the
  `privateTransaction` middleware)
- [ ] handler calls query function to create transaction
- [ ] Sort database errors in `onError`. Proposed: a function in `packages/db`
  returns a category and `apps/api` maps it to a status.
  - Unavailable: `SQLSTATE` starting `08`, `53` or `57P`, Node codes such as
    `ECONNREFUSED`, and pool timeouts. Pool timeouts have no code, only a
    message, so test that against a real pool. Where a lock timeout (`55P03`)
    belongs is open; proposed 503.
  - `withTransaction` rejects with an `AggregateError` when ROLLBACK also
    fails; the original error is first.
  - Done with the logging work (2026-12-31): `ApiHttpError` allows 503, and the
    logger drops a constraint error's `detail`, which contains the value.
- [ ] Retry once in `withTransaction`. Build with the first write that touches
  several rows.
  - Release the connection before the delay, and log every retry: regular
    deadlocks usually mean two code paths lock the same rows in different
    orders.
  - Document on `withTransaction` that the callback may run twice: no effects
    outside the database, read what it depends on inside the callback, and let
    database errors through.
  - Test the retry logic with a fake, and the behaviour with two real
    connections. Work out how to make them deadlock every time.
- [ ] Duplicate email in the signup handler. Catch it outside
  `c.var.transaction(...)`, since the failed insert has already aborted the
  transaction. Check the error's `constraint`: `email` and `auth_id` are both
  unique and both give `23505`. Never send `detail` to the client.
- [x] move SQL functions into the db package (2026-12-29: a TS lib over PgTyped,
  not stored procedures; `set_config` stays in `privateTransaction`)
  - Can we use stored proceedures so we can keep the select functionality
    fulling in SQL, allowing us to test them with pgTap? I imagine this might
    make releasing new changes a bit of a pain because we would then require a
    migration for any change to the data we retrieve or insert. But it would
    allow us to test the SQL without doing it over a DB connection which would
    be faster. The other downside is we may not be able to use PGTyped to
    generate the types at that point (not sure). Maybe the better solution is a
    TS lib in packages/db we can import into apps/api
- AI: the Hono route, the client schema, their tests, following the conventions in `docs/conventions.md`.

### Done when

- `curl` against the local API returns the seeded users, through the app role.
- The API's tests pass without a superuser connection.

## 6. Finalize

- [ ] The rule for writing a `transaction:false` file so a rerun after partial
  failure is safe (dbmate records nothing on failure and replays the file).
- [ ] Consistent rules around file imports
  - extensionless imports?
  - index files as barrel exports only?
- [ ] UI dev skills/rules
  - theming
  - accessibility
  - component reuse
  - code spacing (add new lines to group code or make code more readable)
- [ ] CLI improvements
  - [ ] bw check/fix --typescript/-t --lint/-l --prettier/-p
  - [ ] bw check/fix [package/app]
- [ ] mobile dev skill
  - indicate my poor grammar and typos
  - lean towards brief responses in a more turn-by-turn conversation
  - limited code blocks: instead describe the code flow

## 7. Staging environment

After the endpoint works locally. Everything here needs a real Cloud SQL
instance and Cloud Run service; production repeats the same setup.

### Decide and verify (human)

- [ ] Deployment pipeline: Cloud SQL instance, migration as a Cloud Run Job
  run with `--wait` before the service deploys, same image for both.
  Terraform for roles and instance.
- [ ] Pool sizing: measure `max_connections`, `superuser_reserved_connections`,
  `reserved_connections` and Cloud SQL's own connections on the instance; size
  the per-instance pool against Cloud Run max instances, including revision
  overlap during a deploy, the migration job, and a psql session.
- [ ] How the API gets database credentials on Cloud Run (connector, Auth
  Proxy, IAM database authentication).
- [ ] Cloud SQL lets a role with CREATE on the database install a trusted,
  allowlisted extension without `cloudsqlsuperuser`. If not, fall back to
  installing extensions from the bootstrap (see step 2).
- [ ] Where role definitions live, on Cloud SQL. There is no init hook. Login
  users probably come from Terraform (`google_sql_user`, password or IAM);
  groups, memberships, and the database-level grants are SQL run once through
  the Auth Proxy as `postgres`. The file has two lifecycles: roles are
  cluster-level and run once per cluster; the REVOKE, CONNECT, schema grants,
  and default privileges are per database and run once per database (a second
  database on one cluster, such as a per-run test database, needs only the
  second half). Decide whether to split the file along that line.
- [ ] Forward-only evolution of roles after production exists. Not a dbmate
  migration: `pg_dump` does not capture roles so `schema.sql` cannot police
  them, `CREATE ROLE` needs `CREATEROLE` on the CI credential, history is
  tracked per database, and passwords cannot be committed. Database-level
  grants fail none of those tests and can live beside the DDL that needs them.
  Options for the cluster half: a second dbmate sequence (`--migrations-dir`,
  `--migrations-table`) run by the environment script, or numbered scripts
  with a marker table.
- [ ] Recovery mechanics. Leaning PITR over a per-deploy backup: it needs
  automated backups and WAL archiving enabled at instance creation
  (Terraform), gives a 1-7 day window, and removes the backup step from
  deploys. A PITR always clones to a new instance (about 10 minutes
  for a small database). Script the whole drill: clone, repoint the API's
  instance pointer, re-grant IAM-level connect access, decide whether writes
  are frozen during the restore, keep the old instance for forensics.
  Rehearse on staging and time it.

### Learn

- Cloud SQL: `cloudsqlsuperuser`, what the default `postgres` user can and
  cannot do, IAM database authentication, the extension allowlist and config
  defaults that differ from the stock image. Anything that needs superuser
  locally will not port.
- Search terms: "Cloud SQL quotas and limits max_connections", "cloud run
  cloud sql connector node", "cloudsqlsuperuser limitations".

## Next milestones

- **Firebase Auth and request identity.** Skipped here so the API-to-database flow can be seen whole first. The role layout in step 2 does not depend on it, but per-user RLS does. Open question carried forward: how a verified uid reaches PostgreSQL on a pooled connection.
- **Hono RPC inside `@bandwich/api-client`** (decided 2026-12-30). Keep the
  package, but replace its hand-written calls with a thin wrapper around Hono's
  typed client (`hc`). Do it after the API verifies tokens and before there are
  many more routes.
  - Why: the shared Zod schemas already catch changes to response shapes, but
    the URL, the method and which schema belongs to which call are written by
    hand, so renaming a route still compiles and fails with a 404.
  - Keep validating responses at runtime. Type checking only covers an app and
    an API built together, not an installed app calling a newer API.
  - The app's type checking will depend on the API's code, not only on its
    contract. Accepted: one repo, TypeScript only.
  - [ ] Move the Zod schemas to a package of their own. The API imports them
    and `api-client` will import the API's types, which would be circular.
  - [ ] Chain the routes so their types build up: each `register<Name>` returns
    the app, and `createApp()` combines them. `hc` sees `unknown` today.
  - [ ] Import the API in `api-client` with `import type` only, so no server
    code reaches the app.
  - [ ] Make the wrapper require a schema that matches the route's response
    type, and keep turning error envelopes into `ApiError`. RPC types do not
    include errors thrown through `onError`.
  - [ ] Write down the rules for backward-compatible responses. New fields are
    safe, because `z.object()` ignores unknown ones; never use
    `z.strictObject()` for a response. Removing, renaming or retyping a field,
    making it nullable, or adding an enum value breaks installed apps, so
    expand and contract as with migrations.
  - Decide before the first app store release: how to require a minimum app
    version, and whether CI should check a committed `openapi.json` so that
    contract changes show up in review.
- **API logging with levels** (planned 2026-12-30, built 2026-12-31). One shared
  logger, `packages/logger`, for the API and the mobile app: levels, coloured
  output with objects anywhere in the message, JSON for Cloud Logging, request
  IDs, and tests that print no logs unless asked to. The design, the reasons for
  it and the rules on what may be logged are in
  `docs/specs/2026-12-30-logging-design.md`.

  | Where | Colours | Level |
  | --- | --- | --- |
  | Jest | On; off when `CI` is set | Silent; `LOG_LEVEL` to show |
  | API, development | On; `LOG_COLOR=false` for a log file | `debug`, or `LOG_LEVEL` |
  | API, deployed | Off (JSON) | `info`, or `LOG_LEVEL` |
  | Mobile, all development builds and production web | On | `debug` |
  | Mobile, production iOS and Android | Off | `debug` |

  - [x] Human: what is safe to log (2026-12-30). Never credentials or band
    content; names and emails are fine.
  - [x] Human: a Firebase failure that is not the token's fault is a 503, not a
    401 (2026-12-30).
  - [x] AI (delegated 2026-12-30, including the changes to `middleware/auth.ts`
    and the log lines in `apps/api/src/db/`): build it.
  - [x] App (2026-12-31): session logs, what Firebase returns without its
    tokens, and a coloured line per API request. Auth and logging moved to
    `src/services/`. A failed sign-out is logged and keeps the user signed in.
  - [x] Prefixes (2026-12-31): `logger.extend('auth', 'magenta')`. They all
    follow the main logger's level.
  - [x] Show the level by the colour of the time instead of a word
    (2026-12-31). The word stays when colours are off.
  - [x] Only `packages/logger` tests logging (2026-12-31). Log checks removed
    from the API and app tests.
  - [x] Human: check the logs in iOS, Safari and Firefox (2026-12-31).
  - [ ] Before the first deploy: check how long Cloud Logging keeps logs, and
    mention it in the privacy policy. Names and emails of deleted accounts stay
    in the logs until they expire.
- **Mobile error reporting** (raised 2026-12-30, not started). Production logs
  stay on the user's device, so we would not see their errors. Compare services
  such as Sentry and Crashlytics, including web support, before the first app
  store release. Decide then whether names and emails may be sent to it.
  - Until then, on-device logs are in Console.app on iOS (subsystem
    `com.facebook.react.log`, category `javascript`) and in Logcat on Android
    (tag `ReactNativeJS`). iOS normally saves `console.error` to disk but keeps
    `console.warn` only in memory, so warnings may be gone later.
- **Bands and membership.** First multi-tenant tables, first RLS policies, first cross-tenant tests. Replaces the scaffold endpoint.
  - [ ] Make creating a band safe to retry, before the endpoint ships. If the
    connection drops while `COMMIT` waits for its reply, or the phone loses
    the API's response, the band may be saved while the user sees an error. A
    retry must not create a second band. Leaning towards an idempotency key
    sent by the client; `pg_xact_status` only covers the `COMMIT` case and
    cannot recognise a retry.
    - Decide: who generates the key and when; what it is unique within;
      whether it is saved in the same transaction as the band; what a retry
      gets back; what happens if the same key arrives with different data, or
      twice at once; how long keys are kept.
    - Done when a test creates a band, discards the response, sends the same
      request again, and finds one band. A second test sends both at once.
    - Read: [Stripe-like idempotency keys in Postgres](https://brandur.org/idempotency-keys)
      (look for the simpler approach when all the work is in one database) and
      [Traceable commit](https://www.enterprisedb.com/blog/traceable-commit-postgresql-10)
      for background on `pg_xact_status`, under its older name `txid_status`.

## Beyond this milestone

Project-wide items not tied to the database slice above, kept here so they are
not lost.

- Frontend: TanStack Query with a persisted cache as the server-state layer (covers "local first" for now); per-environment config via Expo public env vars.
- API: shared TypeScript types vs OpenAPI codegen for the contract (currently Zod schemas in `packages/api-client`); CORS allowlist for the web origin.
- Secrets: Secret Manager vs Cloud Run env config; the local credential flow.
- Media pipeline: signed URL upload and delivery; background processing (Cloud Run Jobs vs Cloud Tasks).
- Deep link association files served from the web domain.
- Infrastructure: Terraform for Cloud SQL, Cloud Storage, Cloud Run, Firebase Hosting; Firebase emulators in Compose.
- CI/CD: GitHub Actions is in place for checks; deploys undecided. EAS Build and Updates deferred until native sign-in needs them.
- Environments: dev (local Docker), staging, production; preview channels.
- Observability: Cloud Logging and error reporting for the API; database monitoring undecided; mobile error reporting is under "Next milestones".
- Testing: no end-to-end suite.
- Imports: one style for relative imports instead of three (`.js` in packages compiled to `dist/`, `.ts` in packages Node runs directly, none in bundled packages). Plan: write `.ts` everywhere Node runs the code and turn on TypeScript's `rewriteRelativeImportExtensions` for the compiled packages (`types`, `fixtures`, `api-client`, `api`). Also covers: Kanel's generated imports (`tsModuleFormat`/`importsExtension` in `packages/types/kanel.config.cjs`, regenerate, drift check), the Jest preset's `.js`-stripping `moduleNameMapper`, the `tsx` watcher in `pnpm dev:api`, and the "Node packages import with `.js`" line in `docs/conventions.md`. Check whether Metro accepts `.ts` imports, which would make the bundled packages match too.

## Parking lot (raised, not yet needed)

- Does dbmate take a lock against concurrent `up` runs? Test it locally with two invocations.
- Connection-level tests (logins authenticate, `NOLOGIN` roles are refused) need a harness that opens connections from outside the database; revisit when the API has a `pg` pool to borrow.
- The ownership sweep covers relations only. Decide whether functions and types should be swept too now that migrations create them (extension-owned objects would need excluding).
- `schema.sql` is tied to dbmate 2.39 and `pg_dump` 18.7 (the `\restrict` header and version comment). Bumping either is a known regenerate, not drift.
- `CREATE INDEX CONCURRENTLY` and `transaction:false`: revisit when the first index is added. Includes how such a file sets its timeouts, since `SET LOCAL` does nothing there.
- Migration retries: the deploy halts when a migration fails (for example on `lock_timeout`). Add retries with backoff once short lock timeouts start failing on real load.
- `transaction_timeout` (PostgreSQL 17+): whether migrations should bound total lock-holding time, not only each statement.
- Squawk's timeout rules skip create-only migrations. Consider having `./bw gen db migration` write the `SET LOCAL` lines into every new file.
- Backfills as batched jobs, then `ADD CONSTRAINT ... NOT VALID` + `VALIDATE CONSTRAINT`.
