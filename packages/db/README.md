# @bandwich/db

This package is the boundary for the database layer and is **human-owned**
under the project `CLAUDE.md` mentor-mode rules. AI agents do not add schema,
migrations, SQL, roles, policies, indexes, fixtures, or database tests here
unless explicitly delegated for a specific task.

## Decided

- PostgreSQL 18 (`postgres:18` in `docker-compose.yml`, floating minor to
  mirror Cloud SQL's automatic minor updates). Decided 2026-12-11.

## Open decisions (see docs/decisions/0001-hosting-platform.md)

- Data access layer details on top of raw SQL
- Migration tool and deployment ordering
- Connection pooling strategy for the Cloud SQL micro tier
- Role layout: application vs migrations
- Direction of database-to-TypeScript type generation
- Database testing strategy (separate project)

## Local Postgres

    docker compose up -d   # from the repo root; .env is optional
    docker compose ps
