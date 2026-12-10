# Reading Supabase terms outside Supabase

The `supabase/` rule files were written for Supabase's hosted Postgres,
which ships a fixed set of roles and helper functions. This project runs on
Cloud SQL with its own role design. When a rule mentions one of the terms
below, ask the question in the right-hand column instead of repeating the
Supabase form.

| Supabase term | What it is there | The question for this project |
|---|---|---|
| `auth.uid()` | A SQL function returning the signed-in user's id, read from a JWT claim that Supabase's API layer sets on the connection | How does this project propagate the acting user's identity from the Next.js server into the database session, and how does a policy read it? What happens when it is unset? |
| `anon` role | The role the API uses for requests with no signed-in user | Does this project have unauthenticated database access at all? If not, what prevents it? |
| `authenticated` role | The role the API switches to for signed-in users | Which database role does the application connect as, and does that role own the tables it reads? (Owners bypass RLS unless forced.) |
| `service_role` | A role that bypasses RLS for trusted server-side jobs | Which role runs migrations and background jobs, and is it distinct from the application's role? How is its credential kept out of request-handling code? |
| `private` schema for SECURITY DEFINER helpers | A convention: put privileged helpers where the API cannot expose them | If a SECURITY DEFINER function exists, who can execute it, and does it re-check the caller's identity internally? |
| Supavisor, pooler modes, "serverless" connection advice | Supabase's hosted connection pooler | What sits between Cloud Run instances and Cloud SQL, and in which mode? Does the project's identity propagation survive that mode? (Session-level settings do not survive transaction pooling.) |
| Dashboard, SQL editor, Supabase CLI | Hosted tooling | What is the equivalent in this project's migration tooling and local Docker workflow? |
| Links to supabase.com docs | Vendor documentation | Prefer the matching section of the PostgreSQL manual. Keep the Supabase link only when it explains the general mechanism well. |

## Mechanisms that transfer unchanged

Everything below is plain PostgreSQL and applies regardless of host:

- Row-level security itself, `USING` versus `WITH CHECK`, permissive versus
  restrictive policies, `FORCE ROW LEVEL SECURITY`.
- Wrapping a stable function call in a scalar subquery so the planner
  evaluates it once per statement rather than once per row.
- Indexing the columns a policy filters on.
- `SECURITY DEFINER` semantics and the `search_path` hardening pattern.
- `current_setting(..., true)` and `set_config(..., true)` as a
  transaction-scoped way to carry request context into the session.
- Least-privilege grants and the danger of `BYPASSRLS`.

## A note on identity propagation

Supabase solved identity propagation for you. This project has to design
it. That design is one of the central learning deliverables in CLAUDE.md
(PostgreSQL security and RLS: identity propagation, privileged service
access, bypass behavior). When a rule assumes `auth.uid()` exists, the
right move is to surface that the project needs an equivalent and ask how
the human intends to provide it, not to invent one.
