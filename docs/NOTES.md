- determine project tech
  - frontend
      - server state: TanStack Query with persisted cache (covers "local first" for now)
      - per-environment config via Expo public env vars
  - backend
      - Firebase Auth; client sends bearer token to the API
      - API type sharing: shared TS types or OpenAPI codegen
      - CORS allowlist for the web origin
      - secrets: Secret Manager vs Cloud Run env config; local credential flow
      - media pipeline: signed URL upload/delivery; background processing (Cloud Run Jobs vs Cloud Tasks)
      - deep link association files served from the web domain
  - dev infrastructure
      - Docker Compose (PostgreSQL sandbox, emulators)
  - infrastructure
      - Terraform
      - Google Cloud Storage
      - Google Cloud SQL (see docs/decisions/0001-hosting-platform.md)
      - Cloud Run (API)
      - Firebase Hosting (static web)
  - CI/CD
      - GH Actions? Firebase?
      - EAS Build & Updates
  - E2E testing
      - No E2E testing
- API design (human-owned)
  - API style (REST, RPC, tRPC) and request/response contract
  - authorization enforcement point and how caller identity reaches PostgreSQL
- DB access layer (human-owned)
  - raw SQL
  - migrations: dbmate, forward only, separate deploy step (done; docs/TODO.md step 1)
  - connection pooling strategy (db-f1-micro limit ~25 connections)
  - database role layout: done, docs/decisions/0002-database-roles.md
- observability
  - mobile side not important
  - backend? Cloud Logging, error reporting
  - DB?
- mock DB data (human-owned)
  - deterministic fixtures for tests vs volume for performance experiments
- environments: dev (local Docker), staging, production; preview channels
- determine how DB is developed and deployed (hosting decided in ADR 0001;
  local workflow decided, docs/TODO.md step 1; deploy pipeline open)
- determine DB testing tools and test boundary for RLS coverage (human-owned;
  pgTAP in a throwaway container, docs/TODO.md step 2; RLS itself not started)


- DB migrations
  - dbmate (done; `./bw db migrate|status|reset`, `./bw gen db migration`)
  - squawk for migration linting, local and CI (done; `pnpm --filter @bandwich/db lint`)
  - Kenel to generate table types from DB (useful for populating mock data)
    - kenel-zod can help create Zod from DB types. might allow us to
      create zod validation for data getting passed to DB
  - PGTyped to generate types from SQL queries (useful for typing raw query
    input/results)
- mocks
  - keep in separate packages or export subpaths (`@bandwich/db/mocks`)
  - zod-fixture to potentially generate mock data from zod schemas but need to
    check if it works with the latest zod
