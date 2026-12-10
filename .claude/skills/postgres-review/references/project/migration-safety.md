# Migration safety checklist

Questions to ask of any migration before it runs against a database with
live traffic. Written as questions on purpose: the answers are the human's
design work. Each question names the PostgreSQL manual topic to read.

## Locks

- Which lock level does each statement in this migration take, on which
  tables, and for how long? Distinguish "takes a brief ACCESS EXCLUSIVE
  lock" from "holds ACCESS EXCLUSIVE for the duration of a table rewrite".
  *Manual: Explicit Locking, table-level lock modes; ALTER TABLE notes on
  which forms rewrite the table.*
- If this statement waits for a lock behind a long-running query, what
  happens to every query queued behind it? Have you set `lock_timeout` for
  the migration session, and what does the migration do when it fires?
  *Manual: `lock_timeout` in Client Connection Defaults.*
- Does the migration run inside one transaction? Which statements cannot
  run inside a transaction block, and how does the tooling handle them?
  *Manual: CREATE INDEX CONCURRENTLY restrictions.*

## Adding columns

- Does the new column have a default? For which PostgreSQL versions is
  adding a column with a non-volatile default metadata-only, and when does
  it still rewrite the table? *Manual: ALTER TABLE, notes on ADD COLUMN
  with DEFAULT; release notes for 11.*
- If the column is `NOT NULL`, how will existing rows satisfy it without a
  rewrite or a long lock? *Topic: expand-and-contract; NOT NULL via CHECK
  constraint NOT VALID then VALIDATE, then promotion in 12+.*

## Constraints

- Can this constraint be added as `NOT VALID` first and validated later?
  What lock does each phase take? *Manual: ALTER TABLE ADD CONSTRAINT with
  NOT VALID; VALIDATE CONSTRAINT.*
- For a foreign key: is the referenced column indexed, and is the
  referencing column indexed? What does a delete on the parent cost if the
  child side is not indexed? *supabase/schema-foreign-key-indexes.md.*
- For a unique constraint: can it be built from a concurrently created
  unique index instead of a blocking ADD CONSTRAINT? *Manual: ADD
  CONSTRAINT USING INDEX.*

## Indexes

- Is every index created `CONCURRENTLY` in the migration that runs
  against live data? What state is the index left in if that fails, and
  how will you detect and clean up an invalid index? *Manual: Building
  Indexes Concurrently; `pg_index.indisvalid`.*
- Have you measured the index build time on a dataset of representative
  size on the local Docker instance before running it live?

## Backfills

- Is the backfill batched? How large is a batch, how long does one take,
  and what is the pause between batches? What does each batch lock?
- Is the backfill idempotent, so a crash halfway can be rerun safely?
- Is it a separate deploy step from the schema change, and can it run
  while the application is serving traffic with both old and new code?

## Compatibility with running code

- At the moment the migration commits, which application versions are
  running? Does every one of them still work against the new schema?
  Does the previous version still work if you roll the application back?
- If you are renaming or dropping, what is the expand phase, what is the
  contract phase, and how many deploys separate them? *Topic:
  expand-and-contract, also called parallel change.*
- Does the ORM or query layer cache column lists in a way that breaks when
  a column disappears between its schema read and its query?

## Deployment ordering and failure

- Written down, in order: migration, application deploy, backfill, contract
  migration. Which steps are reversible on their own? Which are not?
- If the migration fails halfway, what state is the database in, and is
  the migration tooling's record of applied migrations consistent with it?
- Is there a point of no return (a destructive DROP, a type change that
  loses precision)? Is there a verified backup taken immediately before
  it? *project/backup-restore-recovery.md.*

## Measurement

- Have you run the migration against the local Docker instance loaded with
  representative volume, with `log_lock_waits` on, and read the result?
- For anything that touches a hot table, have you run a synthetic
  read/write workload at the same time and recorded what stalled?

## Tools to investigate

- Migration linters that flag dangerous DDL patterns (search: "Postgres
  migration linter", "squawk"). Adding one to CI is implementation-mode
  work once you have decided what it should enforce.
- `lock_timeout`, `statement_timeout`, and `log_lock_waits` as per-session
  migration settings.
- `pg_stat_activity` and `pg_locks` for watching a migration from a second
  session.
