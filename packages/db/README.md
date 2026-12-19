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

## Open decisions (see docs/decisions/0001-hosting-platform.md and docs/TODO.md)

- Data access layer details on top of raw SQL
- Connection pooling strategy for the Cloud SQL micro tier
- Role bootstrap on Cloud SQL and forward-only evolution of roles
- Direction of database-to-TypeScript type generation
- Database testing strategy (harness undecided; first assertions listed in
  `docs/TODO.md`)

## Local Postgres

    ./bw db migrate   # start postgres if needed, apply pending migrations, write schema.sql
    ./bw db status    # applied and pending migrations
    ./bw db reset     # wipe the data volume (roles bootstrap reruns), migrate from scratch
    ./bw dev api      # the above migrate, then the API and client watchers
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

    docker compose exec postgres psql -U bandwich -d bandwich

## Database tests (pgTAP)

    pnpm test:db                                # every tests/*.sql
    pnpm test:db -- --verbose /tests/roles.sql  # one file, show each assertion
    PGTAP_USER=migrator pnpm test:db            # connect as a different login

Tests run against a throwaway PostgreSQL, never the dev container.
`scripts/test.sh` starts `docker-compose.test.yml` under its own Compose
project (`bandwich-test`) on an empty tmpfs data directory, so `initdb` and
the role bootstrap run from scratch on every run and a broken `init.sql`
fails the suite (the container logs are printed). It then applies
`migrations/` with dbmate, connecting as `migrator` switched to `owner`
exactly as production will, so a failing migration fails the suite and every
migrated object is owned by `owner`. The migrations are mounted read-only
and the schema dump is disabled, so a test run never rewrites `schema.sql`.
Finally it creates the `pgtap` extension, loads `tests/_prelude.sql` and the
test files with psql, runs `pg_prove --runtests` once, and tears the project
down whether or not the tests passed. A run costs about two seconds on top
of the tests.

The test container is built from `docker/Dockerfile`: stock `postgres:18`
plus the `postgresql-18-pgtap` and `pg_prove` packages from the PGDG
repository the image already uses. It runs with `lc_messages=C` so error
messages asserted with `throws_ok` are the untranslated English in the
server source. The dev container in `docker-compose.yml` stays stock and
has none of this. After changing the Dockerfile run
`docker compose -p bandwich-test -f docker-compose.test.yml build`.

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
