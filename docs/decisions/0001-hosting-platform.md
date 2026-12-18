# ADR 0001: Hosting platform

**Status:** Accepted, 2026-12-10

## Decision

- **Database:** Google Cloud SQL for PostgreSQL. Start on the `db-f1-micro`
  shared-core tier; move to a dedicated-core tier when an SLA or more memory
  is needed.
- **Application server:** Next.js on Firebase App Hosting (built on Cloud Run).
- **File storage:** Google Cloud Storage (already in use).
- **Local operations sandbox:** Docker PostgreSQL for destructive, recovery,
  and performance experiments that the managed service hides or forbids.

## Context

The project is both a band management app and a PostgreSQL learning
environment (see CLAUDE.md). Hosting was chosen against three criteria:
the app must keep working through periods of band inactivity, the owner
already runs GCP storage and Firebase hosting, and the owner wants to
operate as much of PostgreSQL as a managed service allows.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Supabase Free | Projects pause after 7 days idle and need a manual restore. |
| Supabase Pro ($25/mo) | Always on and cheapest bundled option, but backups, PITR, pooling, and extensions are managed for you; `postgres` is not a true superuser; RLS model is opinionated around Supabase auth. Less operations exposure. |
| Neon | Cheapest when idle and excellent branching for migration rehearsal, but the separated storage architecture hides WAL, checkpoints, vacuum tuning, and backup configuration. Least operations exposure. |
| Vercel for Next.js | Hobby tier is non-commercial only; Pro is $20/seat. Adds a second vendor when Firebase App Hosting already fits the existing Firebase setup. |

## Consequences

- Cloud SQL runs continuously; expect roughly $10/month on the micro tier
  before the app server. The micro tier has no SLA and about 0.6 GB RAM.
- Connection limits on the micro tier are low (around 25). Next.js server
  functions on Cloud Run open their own connections, so pooling is a
  first-week concern, not a later optimization.
- The owner configures Postgres flags, backups, point-in-time recovery,
  maintenance windows, and upgrades. These are human-owned learning tasks
  under CLAUDE.md mentor mode.
- Cloud Run to Cloud SQL connectivity (Auth Proxy connector or private IP)
  is part of the architecture to be designed.
- Operations topics the managed service hides (WAL files on disk, host-level
  tuning, manual base backups) are practiced on the local Docker instance.

## Decisons Made

- PostgreSQL 18 (2026-12-11). It is the default major on Cloud SQL, and
  every candidate tool (dbmate, kanel, squawk, PGTyped) works over the wire
  protocol or system catalogs, so the major does not constrain them. The
  local image is `postgres:18` with a floating minor, mirroring Cloud SQL's
  policy of adopting new minors within 30 days; a pinned minor would drift
  behind production within weeks. Minor releases carry only bug and security
  fixes, so a local 18.7 against a Cloud SQL 18.6 is not a compatibility
  concern.
- expand/contract migrations
- forward only migrations
- take a backup before migrations run as part of the deploy
    - rollback means applying the backup (make an easy way to do this)
- migrations applied as a separate step in the deploy (ie. not on app start)
- application code deployed after migrations run in the deploy

## Open decisions (human-owned)

- Region
- backup window and retention
- PITR on/off,
- connection method from App Hosting
- pooling strategy
- database role bootstrap on Cloud SQL (layout decided in ADR 0002)
