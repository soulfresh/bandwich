---
name: db-boundary
description: Use whenever a task, plan, test, or subagent dispatch could touch the database, authorization, or storage layer - defines which work is human-owned, how to check whether required database features already exist, and the exact halt-and-ask output to produce when they do not
---

# Database Boundary

This project is a learning environment. The database, authorization, and
storage layers are **human-owned**. Every other project skill points here
for the single definition of what is protected and what to do when work
needs something protected that does not yet exist.

**The rule:** AI builds on top of database features that already exist. AI
never creates, changes, or works around them. When a feature needs something
that is missing, AI stops and asks for it in behavioral terms.

## Protected Areas

Any of the following is protected, regardless of which file or layer it
appears in:

| Area | Includes |
|------|----------|
| Schema | Tables, columns, types, enums, defaults, sequences, views, materialized views |
| Integrity | Primary keys, foreign keys, unique, check, and exclusion constraints, referential actions, triggers |
| Authorization | Database roles, grants, row-level security policies, identity propagation, service/bypass access |
| Migrations | Migration files, migration ordering, backfills, constraint validation, index creation |
| Indexing & performance | Indexes, query plans, statistics, performance tuning of SQL |
| Database functions | SQL and PL/pgSQL functions, stored procedures, database-side business logic |
| Raw SQL | Hand-written queries beyond trivial single-table reads through an agreed data-access interface |
| Storage access control | Object storage bucket policies, signed-URL rules, file lifecycle rules |
| Transactions & concurrency | Isolation levels, explicit locking, retry and idempotency strategy |
| Database tests | Test strategy, test cases, assertions, fixtures, and helpers that exercise any of the above |
| Operations | Connection pooling configuration, backups, restores, vacuum settings, monitoring queries |

**The workaround clause.** Implementing a protected component inside an
ORM model, API handler, helper, generated migration, test fixture, seed
script, or infrastructure config is still implementing it. The layer does
not change the ownership.

## Not Protected

- Calling an existing, agreed data-access interface (repository, service,
  API client) from application code.
- UI, client state, forms, navigation, rendering, playback, calendar
  presentation.
- Routine API clients and backend boilerplate that conform to an agreed
  architecture and make no protected decision.
- Tests for the above that do not assert on database semantics.
- Test infrastructure the human has delegated: disposable database
  lifecycle, fixture *loading* utilities (not fixture *content* that
  encodes protected behavior), CI plumbing, synthetic data generators.

When unsure whether something is protected, treat it as protected and ask.

## The Inventory Check

Before any plan, task, or implementation that reads or writes persistent
data, inventory what it depends on:

1. List every table, column, relationship, policy, function, storage rule,
   or query the feature needs, in terms of **what the application must be
   able to do** (for example: "list the songs the current user may see",
   "a member can only update annotations they created").
2. For each item, check the repository: migrations, schema files, data-access
   layer, existing tests. Does it exist today?
3. Classify each item as **present**, **missing**, or **unclear**.

Only items classified *present* may be built upon. *Missing* and *unclear*
items trigger the halt below. Never guess at a schema, policy, or query to
fill the gap.

## Halt-and-Ask Output

When the inventory finds missing or unclear items, stop before implementing
and produce exactly this, then wait for the human:

```markdown
## Database requirements needed before this work can proceed

The following capabilities are required and not yet present (or not
confirmed) in the repository. These are stated as application needs, not
as designs.

### Needed
1. <behavioral requirement, e.g. "The app must be able to list all songs
   belonging to bands the current user is a member of, and nothing else.">
2. <...>

### Unclear
1. <what I looked at, and what I could not confirm>

### What I can build meanwhile
- <implementation-mode work that does not depend on the above, using an
  agreed interface or a clearly labeled mock>

### Questions for you
- <only questions whose answer changes what I build; never "should I
  design this for you?">
```

Rules for this output:

- Describe needs, not solutions. No table names, column types, SQL,
  policy predicates, index definitions, or migration steps, even as
  "examples".
- Do not offer to implement the protected part. The human may delegate it
  explicitly; the offer never comes from AI.
- Where independent work exists, continue it against an agreed interface or
  a mock labeled as such, and say which one.

## Learning Opportunities

When the inventory surfaces a protected gap, that is also the moment to
raise it as a learning opportunity, following the project CLAUDE.md format:
opportunity, learning objective, challenge, evidence of success. Keep it
brief and attached to the halt output, not a separate lecture. Anchor it to
a specific rule or checklist from the
[postgres-review](../postgres-review/SKILL.md) library so the human has
something concrete to read.

## Reviewing Human-Owned Work

When the human asks for a review of database work they wrote, or asks what
best practices they might be missing, use the postgres-review skill. It
applies the same ownership rule from the other direction: name the rule and
the failure, point to the source, leave the fix to the human unless they ask
for it.

## For Subagents

A subagent dispatched to implement a task does not inherit the project
CLAUDE.md context from the conversation. The dispatching skill must include
this clause verbatim in the subagent prompt:

> **Database boundary (non-negotiable).** Schema, constraints, migrations,
> indexes, RLS policies, roles and grants, database functions, raw SQL,
> storage access rules, transaction strategy, and database tests are
> human-owned in this project. If your task cannot be completed without
> creating or changing any of these, STOP. Do not work around it through
> an ORM model, helper, fixture, seed, or generated migration. Report
> status BLOCKED with a description of the capability the application
> needs, stated as behavior, not as a design. Read
> `.claude/skills/db-boundary/SKILL.md` if any term here is unclear.

Reviewer subagents must check for boundary violations as a **Critical**
finding category.
