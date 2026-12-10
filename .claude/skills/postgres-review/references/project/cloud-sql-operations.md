# Cloud SQL operations checklist

Questions specific to running PostgreSQL on Google Cloud SQL from a
Next.js application on Firebase App Hosting (Cloud Run). Decided in
`docs/decisions/0001-hosting-platform.md`. These are human-owned
decisions; the checklist exists so none are made by default.

## Instance creation

- Edition and tier: what does the console default to, and what does that
  cost versus the shared-core tier you intend? Is high availability on by
  default?
- Region: where is Firebase App Hosting running, and what is the latency
  penalty for a database in a different region?
- PostgreSQL major version: which one, and what does the Cloud SQL
  documentation say about the upgrade path and about extensions available
  on it?
- Storage: fixed size or automatic increase? What is the risk of each for
  a small app with a runaway write bug?
- Connectivity: public IP with authorized networks, private IP, or the
  Cloud SQL Auth Proxy connector? Which one does App Hosting support
  natively, and what does each expose?

## Flags and defaults

- Which `postgresql.conf` settings can you change through flags, and
  which does Cloud SQL reserve? *Cloud SQL docs: Configure database flags.*
- On roughly 0.6 GB of memory, what are `shared_buffers`, `work_mem`, and
  `maintenance_work_mem` set to, and have you checked rather than
  assumed? What does `work_mem` multiply by under a complex query?
  *microsoft/connection-management.md.*
- Is `log_min_duration_statement` set so slow queries are logged? Is
  `log_lock_waits` on? Where do the logs go and how do you read them?
- Is `pg_stat_statements` available and enabled?
  *supabase/monitor-pg-stat-statements.md.*

## Connections

- What is the maximum connection count on the chosen tier? How many does
  Cloud SQL reserve for itself?
- Each Cloud Run instance of the Next.js server holds its own connections.
  At N concurrent instances with a pool of size P each, what is the total,
  and when does it exceed the cap? Who notices first?
- Where does pooling live: in the application process, a sidecar, a
  separate service, or nowhere? What does each cost in money and in
  complexity for a band-sized app?
- If a pooler runs in transaction mode, what does that break: session
  variables, prepared statements, advisory locks, LISTEN/NOTIFY? Does the
  project's identity propagation survive it?
  *microsoft/row-level-security.md; supabase/conn-prepared-statements.md.*
- What are the idle timeouts at each hop: Cloud Run, the proxy, the
  pooler, Postgres itself?

## Roles and credentials

- Which roles exist beyond the default `postgres`, and what can the
  default `postgres` role do on Cloud SQL that a true superuser could not,
  or vice versa?
- Does the application connect as a role that owns the tables? If so, RLS
  is not enforced on it unless forced.
- How are credentials delivered to App Hosting: Secret Manager, IAM
  database authentication, or environment variables? What is rotated, and
  how?

## Maintenance and upgrades

- When is the maintenance window, and what happens to connections during
  it? Does the application reconnect cleanly?
- Minor version updates are automatic; major version upgrades are not.
  What is the procedure, and have you rehearsed it on a clone?

## Observability

- Which Cloud SQL metrics will you watch: connections, CPU, memory,
  storage, replication lag if any, lock waits? What are the thresholds
  that should alert?
- Is Query Insights enabled? What does it show that `pg_stat_statements`
  does not, and the reverse?
- How do you correlate a slow request in App Hosting logs with the query
  that caused it?

## What the managed service hides

Practice these on the local Docker instance instead:

- Reading WAL files and understanding checkpoint behavior.
- Taking and restoring a base backup by hand.
- Changing reserved settings to see their effect.
- Simulating disk full, out-of-memory, and crash recovery.

## Cost guardrails

- Is there a budget alert on the project at a threshold just above the
  expected monthly cost?
- Which actions silently raise cost: enabling HA, increasing storage,
  turning on PITR with long retention, creating a read replica, leaving a
  restored clone running?
