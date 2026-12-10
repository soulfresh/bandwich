# Database testing checklist

Questions for deciding what to test at the database layer, how, and with
what. The human owns the strategy, the cases, and the assertions. This file
helps make sure nothing is forgotten; it does not propose tests.

## Choosing the boundary

- For each invariant, where is it enforced: constraint, trigger, policy,
  application code, or several? A test should run at the layer that
  enforces it. What would a test at a different layer actually prove?
- Which of these needs a real PostgreSQL instance to mean anything?
  Constraints, RLS, isolation behavior, migrations, and plans all do. What
  in your test suite is currently proving database behavior against a
  mock?
- Is this a correctness test (must pass in CI every time) or a performance
  experiment (measured, recorded, compared)? Keep them in different places
  with different pass criteria.

## Schema and integrity

- For every constraint: is there a test that attempts the violation and
  asserts rejection? Is there a test that the allowed edge case is
  accepted?
- For every referential action (CASCADE, RESTRICT, SET NULL): a test that
  exercises the parent-side operation and asserts the child-side result?
- For defaults, generated columns, and triggers: a test that inserts
  without the value and asserts what the database filled in?
- For uniqueness that is partial or expression-based: tests for both the
  covered and the uncovered case?

## Authorization and RLS

- Which role does the test connect as? Is it the same role the application
  uses in production, with the same ownership relationship to the tables?
  Tests run as the table owner pass regardless of policy unless RLS is
  forced. *microsoft/row-level-security.md.*
- Have you written the authorization matrix: for each table, each role or
  membership state, each of SELECT, INSERT, UPDATE, DELETE, the expected
  outcome? Is every cell covered by a test, including the denied ones?
- Users in more than one band: a test that a user sees exactly the union
  of their bands' data and nothing else?
- Membership change: a test that access disappears when membership is
  removed, within the same test, not just that it exists when present?
- Privileged connection: a test that the migration or job role can do what
  it must, and a test documenting what it bypasses?
- Does any test exercise the policy through the same identity-propagation
  mechanism production uses, rather than by setting a variable the
  application never sets?

## Transactions and concurrency

- Rollback: a test that a multi-statement operation leaves no partial
  state when the last statement fails?
- Race conditions: for each "check then act" in the application, have you
  identified the interleaving that breaks it, and can you force that
  interleaving in a test with two sessions?
- Isolation level: a test that demonstrates the anomaly the chosen level
  prevents, and one that demonstrates an anomaly it does not?
  *Manual: Transaction Isolation.*
- Idempotency: a test that replaying an operation produces the same final
  state?
- Deadlocks: have you provoked one deliberately and seen what the
  application does with the error?

## Migrations

- A test that applies all migrations from empty and from the previous
  release's schema with representative data loaded?
- A test that the backfill produces the expected values and is rerunnable?
- A test that the application version before the migration still works
  against the migrated schema?
- Lock behavior under load is a measurement, not a unit test. Where is it
  recorded? *project/migration-safety.md.*

## Query behavior and performance

- For queries that matter, an EXPLAIN captured against representative data
  volume, with the expected plan shape written down, so a regression is
  visible? Is that an assertion or a recorded experiment?
- Are statistics current when you measure? What changes if you ANALYZE
  first?

## Test infrastructure

- How does each test get an isolated database state: transaction rollback,
  template database copy, fresh container, truncate? What does each cost
  and what can each not isolate (sequences, advisory locks, connections)?
- Are fixtures deterministic? Do they encode any protected behavior (a
  policy, an invariant) that should instead be the subject of a test?
- Can the whole suite run in CI against a real PostgreSQL of the same
  major version as Cloud SQL?

## Tools to investigate

Categories first; pick after reading.

- SQL-native test frameworks (search: pgTAP, pg_prove).
- Disposable PostgreSQL for tests (search: Testcontainers, embedded
  postgres, Docker Compose test services).
- Running tests under a specific role and identity context (search: SET
  ROLE in tests, `set_config` per test).
- Concurrency test harnesses that coordinate two sessions (search:
  pg_isolation tester, isolationtester spec files).
- Workload generators for performance experiments (search: pgbench custom
  scripts).

## Evidence that a test works

For every protected test: what change to the schema, policy, or function
would make it fail? If you cannot name one, the test is not testing that
thing. Try making the change on the local instance and confirm the test
goes red.
