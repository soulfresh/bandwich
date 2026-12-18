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

    docker compose up -d   # from the repo root; .env is optional
    docker compose ps
    docker compose down -v # reset: wipes the data volume so init runs again

`docker-entrypoint-initdb.d/init.sh` runs `sql/init.sql` once, on an empty
data volume, as the compose superuser, in a single transaction. It creates
the roles above and the database-level grants. Passwords come from
`MIGRATOR_PASSWORD` and `APPLICATION_PASSWORD` (defaults in
`docker-compose.yml`, overridable in the root `.env`). The script must stay
executable (`chmod +x`); Docker Desktop reports mounted files as executable
and then enforces the real mode.

Check the result as the superuser with `\du`, `\drg`, `\l`, `\dn+ public`:

    docker compose exec postgres psql -U bandwich -d bandwich
