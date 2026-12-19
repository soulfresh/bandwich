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

## 1. Migration tool and the first migration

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
- [ ] Recovery mechanics (carried to the deploy milestone). Leaning PITR over a
  per-deploy backup: it needs automated backups and WAL archiving enabled at
  instance creation (Terraform), gives a 1-7 day window, and removes the backup
  step from deploys. A PITR always clones to a new instance (about 10 minutes
  for a small database). Script the whole drill: clone, repoint the API's
  instance pointer, re-grant IAM-level connect access, decide whether writes
  are frozen during the restore, keep the old instance for forensics.
  Rehearse on staging and time it.
- [x] Transactions on by default, with `transaction:false` per file when needed
- [ ] The rule for writing a `transaction:false` file so a rerun after partial
  failure is safe (dbmate records nothing on failure and replays the file).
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
  - first name: string nullable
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

- AI: install dbmate, add package scripts (`db:migrate`, `db:status`,
  `db:dump`), wire a `DATABASE_URL` convention into `.env.example`, add a CI
  step that runs migrations against a disposable container and fails if the
  resulting `schema.sql` differs from the committed one.
- AI: add squawk as a CI lint over migration files once the migration directory
  exists. Its parser targets PostgreSQL 17 syntax; expect gaps on 18-only DDL.
- Human: the migration file itself.

### Done when

- `pnpm db:migrate` against a fresh container creates the table and `schema.sql` reflects it.
- Running it twice is a no-op.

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
  Assumption to verify on the first staging instance: Cloud SQL lets a role
  with CREATE on the database install a trusted, allowlisted extension
  without `cloudsqlsuperuser`. If not, fall back to the bootstrap option.
  Tests to write first: `application`, `write`, `readonly` cannot
  `CREATE EXTENSION`; `owner` can; after migrations `pg_extension` lists
  `citext`. Not installed yet; failing tests come first.
- [ ] Least-privilege leftovers, decided to leave for now and assert in tests:
  PUBLIC keeps USAGE on the `public` schema (`=U` in `\dn+`); PUBLIC keeps
  CONNECT on the `postgres` and `template1` databases (tools such as `dbmate
  create`, `createdb`, and the Terraform provider connect to `postgres`, and
  Cloud SQL will not let you remove it). TEMPORARY is granted to `write`, not
  `readonly`.
- [ ] The test harness: pgTAP, plain SQL run from Jest, or something else. Where
  tests live, how they get a fresh database, how they connect as different
  roles.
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
- [ ] The role tests. One line each; decide later which to implement and where.
  Verified by hand on 2026-12-18 unless marked (unchecked).

  Schema changes
  - [x] `application` cannot create a table. `migrator` cannot either without
    switching (red-checked with `INHERIT TRUE`). `readonly` and `write`
    cannot. `owner` can.
  - `application` cannot `SET ROLE owner`.
  - `migrator` can `SET ROLE owner` and `SET ROLE readonly`.
  - A table created after `SET ROLE owner` is owned by `owner`; one created
    after `RESET ROLE` as `migrator` is not (the mistake the connection option
    prevents).

  Default privileges
  - [x] A table created after the roles exist is readable and writable by
    `application` with no grant in the migration. Fails against the first
    version of the roles file; the most valuable test in the set. Tested for
    `application` and `write`; red-checked against `FOR ROLE migrator`.
  - [x] The same table is readable and not writable by `readonly`.
  - [x] A sequence created after the roles exist: `readonly` can `currval`, cannot
    `nextval`; `write` can `nextval` and `setval`. The test found `readonly`
    could `nextval` (USAGE permits it); `init.sql` now grants SELECT only.
  - `schema_migrations` is owned by `owner` after the first `dbmate up`.
    (unchecked; proves the connection-string role switch works)

  Ownership
  - [x] Every table in `public` is owned by `owner`. (`tests/ownership.sql`;
    vacuous until migrations load into the harness, pgTAP's own relations
    excluded)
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

  Bootstrap
  - Running the init SQL a second time against the same cluster fails on the
    first `CREATE ROLE` and changes nothing, because it is one transaction.
    (unchecked; documents the run-once contract until the split happens)

### Learn

- PostgreSQL docs: `CREATE ROLE`, `GRANT`, `ALTER DEFAULT PRIVILEGES`, ownership and what owners can do regardless of grants, `NOLOGIN`, `BYPASSRLS`, `FORCE ROW LEVEL SECURITY` (for later, but understand now why owners bypass RLS).
- Cloud SQL: `cloudsqlsuperuser`, what the default `postgres` user can and cannot do, IAM database authentication.
- Testing: pgTAP, Testcontainers, disposable databases per test run.
- psql: `\du`, `\drg` (memberships moved here in 16), `\l`, `\dn+`, `\dp`,
  `\ddp`, `\c db role`, `\conninfo`; start with `-E` to see the catalog
  query behind each. Access lists read `grantee=privs/grantor`; an empty
  grantee is PUBLIC.
- Search terms: "postgres table owner bypass row level security", "alter default privileges for role", "cloudsqlsuperuser limitations", "pgTAP tutorial".

### Build

- AI: disposable-database plumbing for the harness once you have chosen it (container lifecycle, connection helpers, CI job).
- Human: role definitions, bootstrap mechanism, test cases and assertions.
- Human (done 2026-12-18): local roles and bootstrap, verified by hand.

### Done when

- Tests prove the app role cannot change schema and can use a newly migrated table.
- You can explain who owns the users table and why that matters for RLS.

## 3. Generated types with Kanel

### Decide (human)

- [ ] Where generated output lives and whether it is committed or generated in CI. What happens when it drifts from `schema.sql`?
- [ ] Which role Kanel connects as.
- [ ] Whether `kanel-zod` output becomes the source of the API's Zod schemas or stays a database-only artifact (for example, validating data before it reaches the database). `packages/api-client` is currently the single API contract; decide how the two relate.

### Learn

- Kanel config, `extract-pg-schema`, how it maps Postgres types to TypeScript, enum and domain handling.

### Build

- AI: Kanel config, generation script, CI drift check.

### Done when

- `pnpm db:types` produces a `Users` type that matches the migrated table, and CI fails if the output is stale.

## 4. Seed data and factories

### Decide (human)

- [ ] What valid user data looks like (the invariants a factory must respect).
- [ ] Deterministic fixtures for tests vs volume generation for performance experiments: same tool or two?
- [ ] Where seeds run: a dbmate-adjacent script, a `packages/db` export (`@bandwich/db/seed`), or part of the test harness. Which role runs them.
- [ ] Whether `zod-fixture` fits (check it supports the current Zod major), or a hand-written factory is simpler.
- [ ] Packaging: a separate package or an export subpath such as `@bandwich/db/mocks`.

### Build

- AI: factory and seed harness, once the invariants are stated.

### Done when

- A fresh container can be migrated and seeded with one command, repeatably.

## 5. Data-access interface and a scaffold API endpoint

### Decide (human)

- [ ] The shape of the data-access interface in `packages/db` that handlers call. Raw SQL is the plan; decide how queries are organised, typed, and tested. PGTyped would type raw query inputs and results but its last release was March 2025; weigh alternatives.
- [ ] Connection configuration: pool size against the db-f1-micro limit (~25 connections), timeouts, how the API gets credentials locally and on Cloud Run.
- [ ] Error handling at the boundary: what a database error becomes in the API's error envelope.
- [ ] Mark the users-list endpoint as a scaffold to be removed or restricted when membership and auth land. It leaks every user by design.

### Learn

- `pg` pool behaviour, Cloud SQL connection limits, Cloud SQL connectors from Cloud Run.
- Search terms: "node-postgres pool size", "Cloud SQL max_connections db-f1-micro", "cloud run cloud sql connector node".

### Build

- Human: the interface and its first query.
- AI: the Hono route, the client schema, their tests, following the conventions in `docs/conventions.md`.

### Done when

- `curl` against the local API returns the seeded users, through the app role.
- The API's tests pass without a superuser connection.

## Next milestones

- **Firebase Auth and request identity.** Skipped here so the API-to-database flow can be seen whole first. The role layout in step 2 does not depend on it, but per-user RLS does. Open question carried forward: how a verified uid reaches PostgreSQL on a pooled connection.
- **Bands and membership.** First multi-tenant tables, first RLS policies, first cross-tenant tests. Replaces the scaffold endpoint.
- **Deployment pipeline.** Cloud SQL instance, migration as a Cloud Run Job run with `--wait` before the service deploys, same image for both. Terraform for roles and instance.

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
- Observability: Cloud Logging and error reporting for the API; database monitoring undecided; mobile side not important.
- Testing: no end-to-end suite.

## Parking lot (raised, not yet needed)

- Does dbmate take a lock against concurrent `up` runs? Test it locally with two invocations.
- `CREATE INDEX CONCURRENTLY` and `transaction:false`: revisit when the first index is added.
- Backfills as batched jobs, then `ADD CONSTRAINT ... NOT VALID` + `VALIDATE CONSTRAINT`.
- Cloud SQL extension allowlist and config defaults differ from the stock image.
- Backup and point-in-time recovery: see the recovery mechanics item in step 1; rehearse before the first production migration.
- Local-vs-production superuser differences: anything that needs superuser locally will not port.
