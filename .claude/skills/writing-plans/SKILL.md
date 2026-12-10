---
name: writing-plans
description: Use when you have an approved spec for a multi-step task, before touching code - gated on every database dependency already existing in the repository; halts with a database requirements request if any is missing
---

# Writing Plans

## Overview

Write comprehensive implementation plans assuming the engineer has zero
context for our codebase and questionable taste. Document everything they
need to know: which files to touch for each task, code, testing, docs they
might need to check, how to test it. Give them the whole plan as bite-sized
tasks. DRY. YAGNI. TDD. Frequent commits.

Assume they are a skilled developer, but know almost nothing about our
toolset or problem domain. Assume they don't know good test design very well.
Assume they will cross the database boundary unless told, in their own
context, not to.

**Announce at start:** "I'm using the writing-plans skill to create the implementation plan."

**Save plans to:** `docs/plans/YYYY-MM-DD-<feature-name>.md`
(user preferences for plan location override this default). Do not commit
the plan; the user commits.

## The Gate: Database Inventory

**Before writing a single task**, run the inventory check from
[db-boundary](../db-boundary/SKILL.md):

1. From the spec's Ownership Split (or, if the spec lacks one, from the
   spec's requirements), list every table, column, relationship, policy,
   function, storage rule, and query the feature depends on, as
   application capabilities.
2. Verify each against the repository: migrations, schema, data-access
   layer, database tests. Read the files. Do not rely on the spec's claim
   that something is present.
3. Record the result in the plan header (see below).

**If any item is missing or unclear:** do not write the plan. Produce the
halt-and-ask output from db-boundary, save it as
`docs/plans/YYYY-MM-DD-<feature-name>-db-requirements.md`, tell the user,
and stop. When the human reports the protected work is done, re-run the
inventory and start this skill again.

**If everything is present:** proceed. Every task in the plan builds only
on what the inventory confirmed.

## What a Plan May Never Contain

These are plan failures regardless of how they are phrased:

- A task that creates or modifies a migration, schema file, table, column,
  constraint, index, trigger, view, database function, role, grant, or RLS
  policy
- A task that writes raw SQL beyond calling an existing agreed data-access
  interface
- A task that writes or modifies a database test, database test fixture
  content, or seed data that encodes protected behavior
- A task that changes storage bucket policies or signed-URL rules
- A step that "temporarily" validates a database invariant in application
  code because the constraint "isn't there yet"
- A step that mocks a protected behavior so a later task can proceed
  without it, unless the mock is explicitly labeled as a stand-in for a
  specific item the human is building and the spec agreed to it

If writing the plan tempts you toward any of these, the inventory was wrong.
Go back to the gate.

## Scope Check

If the spec covers multiple independent subsystems, it should have been
broken into sub-project specs during brainstorming. If it wasn't, suggest
breaking this into separate plans. Each plan should produce working,
testable software on its own.

## File Structure

Before defining tasks, map out which files will be created or modified and
what each one is responsible for.

- Design units with clear boundaries and well-defined interfaces. Each file
  should have one clear responsibility.
- Prefer smaller, focused files over large ones that do too much.
- Files that change together should live together. Split by responsibility,
  not by technical layer.
- In existing codebases, follow established patterns.
- The data-access interface is a boundary: name the existing functions or
  methods tasks will call, with their signatures, so no task has reason to
  look behind it.

## Task Right-Sizing

A task is the smallest unit that carries its own test cycle and is worth a
fresh reviewer's gate. Fold setup, configuration, scaffolding, and
documentation steps into the task whose deliverable needs them; split only
where a reviewer could meaningfully reject one task while approving its
neighbor. Each task ends with an independently testable deliverable.

## Bite-Sized Task Granularity

**Each step is one action (2-5 minutes):**
- "Write the failing test" - step
- "Run it to make sure it fails" - step
- "Implement the minimal code to make the test pass" - step
- "Run the tests and make sure they pass" - step
- "Commit" - step

## Plan Document Header

**Every plan MUST start with this header:**

```markdown
# [Feature Name] Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development
> (recommended) or executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** [One sentence describing what this builds]

**Architecture:** [2-3 sentences about approach]

**Tech Stack:** [Key technologies/libraries]

**Spec:** [path to the approved spec]

## Database Inventory

Verified on [date] against the repository. Every item below is PRESENT;
this plan does not create or change any of them.

| Capability (behavioral) | Where it exists | Interface tasks will call |
|---|---|---|
| e.g. list songs visible to the current user | `path/to/migration`, `path/to/repository.ts` | `songRepository.listVisible(userId)` |

## Global Constraints

[The spec's project-wide requirements: version floors, dependency limits,
naming and copy rules, platform requirements, one line each, with exact
values copied verbatim from the spec. Every task's requirements implicitly
include this section.]

**Database boundary (non-negotiable).** Schema, constraints, migrations,
indexes, RLS policies, roles and grants, database functions, raw SQL,
storage access rules, transaction strategy, and database tests are
human-owned in this project. If a task cannot be completed without creating
or changing any of these, STOP. Do not work around it through an ORM model,
helper, fixture, seed, or generated migration. Report status BLOCKED with a
description of the capability the application needs, stated as behavior,
not as a design. Read `.claude/skills/db-boundary/SKILL.md` if any term here
is unclear.

---
```

The boundary paragraph is copied verbatim into every plan's Global
Constraints. It travels with each task brief into the implementer's
context, which is the only context a subagent has.

## Task Structure

````markdown
### Task N: [Component Name]

**Files:**
- Create: `exact/path/to/file.ts`
- Modify: `exact/path/to/existing.ts:123-145`
- Test: `tests/exact/path/to/file.test.ts`

**Interfaces:**
- Consumes: [what this task uses from earlier tasks or from the Database
  Inventory table, with exact signatures]
- Produces: [what later tasks rely on: exact function names, parameter and
  return types]

- [ ] **Step 1: Write the failing test**

```typescript
test('specific behavior', () => {
  const result = fn(input);
  expect(result).toBe(expected);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- path/to/file.test.ts -t "specific behavior"`
Expected: FAIL with "fn is not defined"

- [ ] **Step 3: Write minimal implementation**

```typescript
export function fn(input: Input): Output {
  return expected;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- path/to/file.test.ts -t "specific behavior"`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tests/path/file.test.ts src/path/file.ts
git commit -m "feat: add specific feature"
```
````

Commit steps are included because subagents executing plan tasks are
permitted to commit on the working branch; the human reviews the branch
afterward. The controller session never commits on its own.

## No Placeholders

Every step must contain the actual content an engineer needs. These are
**plan failures**:
- "TBD", "TODO", "implement later", "fill in details"
- "Add appropriate error handling" / "add validation" / "handle edge cases"
- "Write tests for the above" (without actual test code)
- "Similar to Task N" (repeat the code)
- Steps that describe what to do without showing how
- References to types, functions, or methods not defined in any task or in
  the Database Inventory table
- "Add the table/column/policy if it doesn't exist"

## Self-Review

After writing the complete plan, look at the spec with fresh eyes and check
the plan against it. Run this yourself, not as a subagent dispatch.

**1. Spec coverage:** Can you point to a task for each requirement in the
implementable half of the spec? List gaps.

**2. Placeholder scan:** Search for the patterns above. Fix them.

**3. Type consistency:** Do signatures and names in later tasks match
earlier tasks and the Database Inventory table?

**4. Boundary scan:** Search every task for the words migration, schema,
table, column, constraint, index, policy, grant, role, trigger, function
(database), SQL, bucket, fixture, seed. Each hit must be a *call to an
existing interface* named in the Database Inventory. Anything else is a
boundary violation: remove it and go back to the gate.

Fix issues inline. If a spec requirement has no task, add the task.

## Execution Handoff

After saving the plan, offer execution choice:

**"Plan complete and saved to `docs/plans/<filename>.md`. Two execution options:**

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per
task, review between tasks, fast iteration

**2. Inline Execution** - Execute tasks in this session using
executing-plans, batch execution with checkpoints

**Which approach?"**

**If Subagent-Driven chosen:** use the subagent-driven-development skill.

**If Inline Execution chosen:** use the executing-plans skill.
