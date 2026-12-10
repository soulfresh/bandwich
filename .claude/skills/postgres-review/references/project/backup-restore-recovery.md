# Backup, restore, and recovery checklist

A backup that has never been restored is a hypothesis. These questions
cover both the managed Cloud SQL features and the hands-on practice that
belongs on the local Docker instance.

## What you are protecting against

- Which failures do you need to recover from: a bad migration, a bad
  application write that deleted or corrupted rows, an operator mistake,
  loss of the instance, loss of the region? Each has a different recovery
  path and a different acceptable data loss.
- What is the acceptable data loss in minutes (recovery point objective)
  and acceptable downtime (recovery time objective) for a band app? Write
  the numbers down; they decide everything below.

## Cloud SQL managed backups

- Are automated backups enabled, in what window, with what retention? What
  does a restore from an automated backup give you: a point in time, or
  the time of the backup only?
- Is point-in-time recovery enabled? What does it cost in storage for
  write-ahead log retention, and what is the maximum lookback? What
  happens to PITR history when you turn it on later rather than at
  creation?
- Where do backups live relative to the instance: same region, or
  elsewhere? What happens to them if the instance is deleted?
- Does a Cloud SQL restore overwrite the instance or create a new one? How
  does the application get repointed, and how long does that take?
- Have you performed a restore to a new instance and connected to it? When?

## Logical backups

- Can you produce a `pg_dump` of the production database from a trusted
  environment, and restore it into the local Docker instance? How long
  does each step take at current size, and how will that scale?
  *Manual: SQL Dump; pg_dump, pg_restore.*
- Which objects does a dump of the database not include (roles, tablespace
  definitions, instance settings)? How are those recreated?
  *Manual: pg_dumpall.*
- Is the dump format one that supports selective and parallel restore?

## Physical backups and WAL (local practice)

The managed service hides these. Practice them on Docker so the concepts
are real.

- Can you take a base backup of the local instance and restore it?
  *Manual: Continuous Archiving and Point-in-Time Recovery; pg_basebackup.*
- Can you configure WAL archiving locally, make changes, then recover to a
  timestamp between two changes? What file tells the server where to stop?
- What is a timeline, and why does recovering to a past point create a new
  one? *Manual: Timelines.*
- After a recovery, what checks tell you the database is consistent and
  complete?

## Recovering from specific incidents

- A migration dropped a column with data. What is your recovery path and
  how much time does it take? Does it require taking the app offline?
- A bug deleted every setlist for one band at 14:32. Can you recover only
  that band's rows without rolling back everyone else's changes since?
  What tooling makes that possible?
- The instance is gone. From what, and in what order, do you rebuild?

## Verifying backups routinely

- Is there a scheduled or at least calendared restore drill? What does it
  check beyond "the restore command exited zero": row counts, a checksum
  of a known table, the application booting against it?
- Who gets told when a backup fails?

## Consistency with object storage

Charts and recordings live in Cloud Storage and their metadata in Postgres.

- If you restore the database to 14:00, what happens to files uploaded at
  14:30? Which direction are orphans acceptable: file without row, or row
  without file?
- Is there a reconciliation job that can detect and report each kind of
  mismatch? *CLAUDE.md learning area: file and external system
  consistency.*
- Does Cloud Storage object versioning or soft delete cover the recovery
  window you chose for the database?

## Tools to investigate

- Cloud SQL documentation: automated backups, point-in-time recovery,
  restore to a different instance, export and import.
- `pg_dump`, `pg_restore`, `pg_dumpall`, `pg_basebackup`, and the recovery
  settings in `postgresql.conf`.
- Running a `pg_restore` into a disposable container as a CI job
  (implementation-mode plumbing once you decide what to verify).
