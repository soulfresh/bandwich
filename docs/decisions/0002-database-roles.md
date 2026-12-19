# ADR 0002: Database roles and local bootstrap

**Status:** Accepted, 2026-12-18. Local layout verified by hand; Cloud SQL
bootstrap and role evolution still open (see `docs/TODO.md`, step 2).
Amended 2026-12-18: `readonly` holds SELECT only on sequences, not USAGE.

## Decision

Three `NOLOGIN` group roles form a one-way ladder, each a member of the one
before it:

| Group | Holds | Inherits |
| --- | --- | --- |
| `readonly` | CONNECT on the database, USAGE on `public`, SELECT on tables, SELECT on sequences | nothing |
| `write` | TEMPORARY on the database, INSERT/UPDATE/DELETE on tables, UPDATE on sequences | `readonly` |
| `owner` | CREATE on `public`; owns every object | `write` |

Two login roles:

- `application`, member of `write`. What the API connects as.
- `migrator`, member of `owner` `WITH INHERIT FALSE, SET TRUE`, plus a
  direct CONNECT on the database. What dbmate connects as. It can log in
  and do nothing until the session runs `SET ROLE owner`, which dbmate's
  connection string does for it.

`owner` owns every table. Default privileges are declared once, `FOR ROLE
owner`, so a table created by any migration is usable by `application` and
`readonly` with no grant in the migration file.

Locally the roles are created by `packages/db/docker-entrypoint-initdb.d/`
on the container's first start, as the compose superuser, in a single
transaction. Resetting is `docker compose down -v`.

## Why one owner

- `ALTER TABLE` requires ownership, not a grant. Mixed owners break the
  second expand/contract migration with "must be owner of table".
- `ALTER DEFAULT PRIVILEGES FOR ROLE x` applies only to objects whose
  creating role is `x`, not its members. One owner means one declaration.
- Every owner bypasses row-level security unless the table is forced. One
  owner means one bypass identity, and it is not the one the API uses.
- Dropping a departed person's role needs no `REASSIGN OWNED`.

Traceability does not need per-person ownership. The server log records
`session_user`, the login identity, even after `SET ROLE`.

## Why `readonly` has SELECT, not USAGE, on sequences

The stock pattern grants USAGE, but on a sequence USAGE permits `nextval`
as well as `currval`. A role that cannot insert has no reason to consume
sequence values. SELECT alone still allows `currval`, `lastval`, and
reading the sequence relation (what `pg_dump` needs). `write` keeps
`currval` through inheritance from `readonly` and gains `nextval` and
`setval` through its own UPDATE. Found by the sequence privilege tests in
`packages/db/tests/roles.sql`, 2026-12-18.

## Why `migrator` does not inherit

With inheritance, a member of `owner` that forgets to switch creates a
table owned by itself, silently reintroducing mixed ownership. Without it,
the same mistake fails on the first statement.

## Why not roles in dbmate migrations

`pg_dump` does not capture roles, so the committed `schema.sql` and its
drift check cannot police them. `CREATE ROLE` would require `CREATEROLE`
on the CI credential. Migration history is tracked per database while roles
are cluster-wide. Passwords cannot be committed. Database-level grants fail
none of these tests and may live beside the DDL that needs them.

## Accepted leftovers

PUBLIC keeps USAGE on `public` and CONNECT on `postgres` and `template1`.
Nobody outside the hierarchy can log in, those databases are empty, and
tooling (`dbmate create`, `createdb`, the Terraform provider) connects to
`postgres`. Cloud SQL does not allow removing it. Both are to be asserted
in tests so the decision is visible.

## Amendment: extensions (2026-12-18)

`owner` also holds CREATE on the database. That privilege permits creating
schemas and installing trusted extensions, nothing more. Migrations install
extensions, so their lifecycle is in migration history and `schema.sql`
stays reproducible from `init.sql` plus `migrations/`. A trusted
extension's objects are owned by the bootstrap superuser whoever installs
it, so the ownership sweep is unaffected and the test is for presence in
`pg_extension`. Assumption to confirm on Cloud SQL: a non-`cloudsqlsuperuser`
role with CREATE on the database can install an allowlisted trusted
extension. See `docs/TODO.md`, step 2.

## Open

- Bootstrap on Cloud SQL: logins via Terraform (password or IAM), groups
  and database grants via SQL through the Auth Proxy.
- Splitting the init SQL into a cluster half and a database half.
- Forward-only evolution of roles after production exists.
- Personal roles: committed roster, per-environment credential, IAM on
  Cloud SQL.
