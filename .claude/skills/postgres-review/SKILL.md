---
name: postgres-review
description: Use when reviewing human-written schema, SQL, migrations, RLS policies, roles, indexes, or database tests, when raising a database learning opportunity, or when the human asks what PostgreSQL best practices they might be missing - a mentor-mode lens over vendored Postgres rule files that names the rule and the failure without supplying the fix
---

# Postgres Review

A mentor-mode review lens over a curated library of PostgreSQL best-practice
rules. The library tells you what experienced Postgres engineers check for.
This skill tells you how to use that knowledge in a project where the
database is human-owned: **surface the gap, explain the failure, point to the
source, leave the fix to the human.**

This skill never authorizes writing or changing database code. Ownership is
defined in [db-boundary](../db-boundary/SKILL.md).

## When to Use

- The human asks for a review of a migration, schema, policy, query,
  function, index, or database test they wrote.
- The brainstorming or writing-plans skill is raising a learning
  opportunity and needs a concrete rule to anchor it.
- The human asks "what am I missing?", "is this a good idea?", or "what
  should I know before I do X?" about anything in the database layer.
- A reviewer subagent is checking a branch where the human explicitly
  delegated protected work, and needs the checklist.
- A performance or operations question comes up (slow query, connection
  errors, lock waits, vacuum, backups).

Do not use it to generate schema, SQL, or policies. If the human asks for
that, the assistance ladder in CLAUDE.md applies: they must request a
complete solution explicitly, and you say that you are providing one.

## The Review Protocol

1. **Read what the human wrote.** Migrations, schema files, policies, tests.
   Ask for their reasoning and intended behavior if it is not written down.
   Review their intent, not just their syntax.
2. **Select applicable rules.** Scan the index below. Pull in every rule
   whose tags match the change. Read the rule files; do not review from
   memory of the titles.
3. **Check each rule against the change.** For each one, decide: satisfied,
   violated, or not determinable from what you can see.
4. **Report using the finding format.** Confirmed defects first, then
   concerns to investigate, then rules that were satisfied (briefly, so the
   human knows what was checked).
5. **Attach learning opportunities** where a finding opens a topic the
   human has not yet worked through, in the CLAUDE.md format.

### Finding format

```markdown
### <Rule title> - <Confirmed defect | Concern to investigate | Satisfied>

**What can fail:** <the observable failure: wrong rows visible, lock held
for N seconds on a table of size M, connection exhaustion at K concurrent
requests, ...>
**Under what conditions:** <when it triggers: table size, concurrency,
pooler mode, role used, ...>
**How to reproduce or test:** <an experiment or test the human could run
to see the failure; describe it, do not write it>
**Source:** references/<vendor>/<file>.md; <official docs section or
search term>
```

### What you may and may not show

- **May:** name the rule, describe the mechanism, quote the "why", point to
  the file and the official documentation, describe an experiment, name a
  Postgres feature or keyword the human should look up.
- **May not, by default:** paste the rule file's corrected SQL, write the
  fixed policy or migration, or describe the fix step by step. The human
  reads the rule file themselves when they want the answer; the file path
  is in every finding for that reason.
- **Escalation:** if the human explicitly asks "show me the fix" or "what
  would the correct SQL look like", provide it and say which rule file it
  came from. That request applies to that finding only.

### Severity

- **Critical:** data visible across tenants, data loss, a migration that
  would block writes on a live table, a policy that is silently not
  enforced (owner bypass, missing FORCE, SECURITY DEFINER leak). Say so
  plainly and first. Educational framing never delays a critical finding.
- **Important:** incorrect behavior under realistic conditions, a missing
  index on a policy or FK column, an unsafe pooling assumption.
- **Minor:** style, naming, non-urgent optimization.

Never approve a deployment with an unresolved Critical.

## Rule Index

Impact ratings are the source's. Read the file before citing it.

### Security and RLS

| File | Rule | Impact |
|---|---|---|
| supabase/security-rls-basics.md | Enable Row Level Security for multi-tenant data | CRITICAL |
| supabase/security-rls-performance.md | Optimize RLS policies for performance | HIGH |
| supabase/security-privileges.md | Apply principle of least privilege | MEDIUM |
| microsoft/row-level-security.md | RLS gotchas: owner bypass, USING vs WITH CHECK, permissive OR, SECURITY DEFINER, view owner context, session SET under pooling | checklist |

### Schema design and integrity

| File | Rule | Impact |
|---|---|---|
| supabase/schema-primary-keys.md | Select optimal primary key strategy | HIGH |
| supabase/schema-data-types.md | Choose appropriate data types | HIGH |
| supabase/schema-constraints.md | Add constraints safely in migrations | HIGH |
| supabase/schema-foreign-key-indexes.md | Index foreign key columns | HIGH |
| supabase/schema-lowercase-identifiers.md | Use lowercase identifiers | MEDIUM |
| supabase/schema-partitioning.md | Partition large tables | MEDIUM-HIGH |
| microsoft/table-partitioning.md | Partitioning gotchas: pruning, default partition, DETACH CONCURRENTLY | checklist |

### Indexing and query performance

| File | Rule | Impact |
|---|---|---|
| supabase/query-missing-indexes.md | Index WHERE and JOIN columns | CRITICAL |
| supabase/query-composite-indexes.md | Composite indexes for multi-column queries | HIGH |
| supabase/query-index-types.md | Choose the right index type | HIGH |
| supabase/query-partial-indexes.md | Partial indexes for filtered queries | HIGH |
| supabase/query-covering-indexes.md | Covering indexes to avoid heap lookups | MEDIUM-HIGH |
| microsoft/advanced-indexing.md | B-tree, GIN, GiST, BRIN, expression and partial index gotchas, index-only scan prerequisites | checklist |
| microsoft/query-performance.md | EXPLAIN reading, bloat, statistics, JIT, parallel query gotchas | checklist |

### Connections and pooling

| File | Rule | Impact |
|---|---|---|
| supabase/conn-pooling.md | Use connection pooling | CRITICAL |
| supabase/conn-limits.md | Set appropriate connection limits | CRITICAL |
| supabase/conn-idle-timeout.md | Configure idle connection timeouts | HIGH |
| supabase/conn-prepared-statements.md | Prepared statements with poolers | HIGH |
| microsoft/connection-management.md | Pooling modes, timeouts, work_mem multiplication, prepared-statement traps | checklist |

### Concurrency and locking

| File | Rule | Impact |
|---|---|---|
| supabase/lock-short-transactions.md | Keep transactions short | MEDIUM-HIGH |
| supabase/lock-deadlock-prevention.md | Consistent lock ordering | MEDIUM-HIGH |
| supabase/lock-skip-locked.md | SKIP LOCKED for queues | MEDIUM-HIGH |
| supabase/lock-advisory.md | Advisory locks | MEDIUM |

### Data access patterns

| File | Rule | Impact |
|---|---|---|
| supabase/data-n-plus-one.md | Eliminate N+1 queries | MEDIUM-HIGH |
| supabase/data-pagination.md | Cursor pagination over OFFSET | MEDIUM-HIGH |
| supabase/data-batch-inserts.md | Batch inserts | MEDIUM |
| supabase/data-upsert.md | UPSERT patterns | MEDIUM |

### Monitoring and maintenance

| File | Rule | Impact |
|---|---|---|
| supabase/monitor-explain-analyze.md | EXPLAIN ANALYZE | LOW-MEDIUM |
| supabase/monitor-pg-stat-statements.md | pg_stat_statements | LOW-MEDIUM |
| supabase/monitor-vacuum-analyze.md | VACUUM and ANALYZE | MEDIUM |

### Advanced features

| File | Rule | Impact |
|---|---|---|
| supabase/advanced-full-text-search.md | tsvector full-text search | MEDIUM |
| supabase/advanced-jsonb-indexing.md | JSONB indexing | MEDIUM |
| microsoft/extensions.md | Extension install and upgrade gotchas | checklist |

### Project checklists (gaps the vendored sets do not cover)

These are written as questions with documentation pointers. They have no
"correct" examples to leak.

| File | Covers |
|---|---|
| project/migration-safety.md | Lock behavior, expand-and-contract, backfills, constraint validation, concurrent indexing, deployment ordering, rollback |
| project/database-testing.md | What to test at the database layer, authorization matrices, concurrency tests, migration tests, test isolation, tools to investigate |
| project/backup-restore-recovery.md | Backups, point-in-time recovery, restore drills, verifying a backup is usable |
| project/cloud-sql-operations.md | Cloud SQL specifics: flags, maintenance, connections from Cloud Run, observability, what the service hides |
| project/supabase-translation.md | How to read Supabase-specific terms in the vendored rules when the project is not on Supabase |

## Reading the Vendored Files

- The Supabase files use `auth.uid()`, `anon`, `authenticated`, and
  `service_role`. This project does not run on Supabase. Read
  `project/supabase-translation.md` before citing any security- or conn-
  rule, and translate the term into the project's own identity propagation
  question rather than repeating the Supabase form.
- The Microsoft files are compact gotcha lists written to correct common
  model mistakes. They are the better source for "what can go wrong";
  the Supabase files are the better source for "why this matters" and for
  the human to read a worked example when they choose to.
- Both sets occasionally carry vendor notes (Supavisor, Azure). Ignore
  them; do not translate them into Cloud SQL advice unless the Cloud SQL
  documentation confirms the equivalent.
- Version gates matter. Confirm the project's PostgreSQL major version
  before citing a feature such as `security_invoker` views (15+),
  `MERGE` (15+), or `DETACH PARTITION CONCURRENTLY` (14+).

## Learning Opportunity Hook

When a finding touches a topic the human has not yet designed, tested, or
measured in this project, append:

```markdown
**Learning opportunity**
- **Opportunity:** <the gap, in this application>
- **Learning objective:** <CLAUDE.md learning area>
- **Challenge:** <what to investigate or decide, phrased as a question>
- **Evidence of success:** <a test or measurement that would prove it>
- **Start here:** references/<file>.md; <official docs topic>
```

Keep it to those five lines. One per finding at most.

## Common Rationalizations

| Excuse | Reality |
|--------|---------|
| "The correct SQL is right there in the file, I'll just paste it" | The file path is the answer key. The human opens it when they decide to. |
| "This is a tiny fix, showing it is faster" | Speed is not the objective in learning areas. Describe the failure and the experiment. |
| "They're clearly stuck, I'll escalate" | Escalation is theirs to request. Offer the next ladder step and wait. |
| "It's a Critical, so I should fix it" | A Critical means say it first and plainly. It does not transfer ownership. |
| "The rule says Supabase, so it doesn't apply" | Translate the term. The underlying Postgres mechanism almost always applies. |
| "I remember what this rule says" | Read the file. Citing a rule you did not read is a finding against you. |

## Maintenance

Vendored files carry a provenance comment under their frontmatter. To
refresh them, re-clone the sources, copy the files, and re-add the comment;
do not hand-edit vendored content except to strip material that is wrong for
this project, and note any such edit in `references/README.md`. Project
checklists are owned by this repository and may be edited freely.
