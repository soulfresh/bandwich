# @bandwich/db

This package is the boundary for the database layer and is **human-owned**
under the project `CLAUDE.md` mentor-mode rules. AI agents do not add schema,
migrations, SQL, roles, policies, indexes, fixtures, or database tests here
unless explicitly delegated for a specific task.

## Open decisions (see docs/decisions/0001-hosting-platform.md)

- PostgreSQL major version (set `POSTGRES_IMAGE_TAG` in the root `.env`)
- Data access layer details on top of raw SQL
- Migration tool and deployment ordering
- Connection pooling strategy for the Cloud SQL micro tier
- Role layout: application vs migrations
- Direction of database-to-TypeScript type generation
- Database testing strategy (separate project)

## Local Postgres

    cp .env.example .env   # at the repo root; set POSTGRES_IMAGE_TAG
    docker compose up -d
    docker compose ps
