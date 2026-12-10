---
name: requesting-code-review
description: Use when completing tasks, implementing major features, or before merging to verify work meets requirements and stayed within the database boundary
---

# Requesting Code Review

Dispatch a code reviewer subagent to catch issues before they cascade. The
reviewer gets precisely crafted context for evaluation, never your session's
history.

**Core principle:** Review early, review often.

## When to Request Review

**Mandatory:**
- After each task in subagent-driven development
- After completing a major feature
- Before merge to main

**Optional but valuable:**
- When stuck (fresh perspective)
- Before refactoring (baseline check)
- After fixing a complex bug

## How to Request

**1. Get git SHAs:**
```bash
BASE_SHA=$(git merge-base main HEAD)   # or the task's recorded base
HEAD_SHA=$(git rev-parse HEAD)
```

**2. Dispatch code reviewer subagent:**

Dispatch a `general-purpose` subagent, filling the template at
[code-reviewer.md](code-reviewer.md). The template's Database Boundary
section is mandatory: the reviewer has no other way to know this project's
ownership rules.

**Placeholders:**
- `[DESCRIPTION]` - brief summary of what you built
- `[PLAN_OR_REQUIREMENTS]` - what it should do. If the human explicitly
  delegated a protected change for this branch, say so here, in their
  words; otherwise the reviewer treats any protected change as a violation.
- `[BASE_SHA]` - starting commit
- `[HEAD_SHA]` - ending commit

**3. Act on feedback:**
- BOUNDARY findings: revert the protected change and produce the
  halt-and-ask output from [db-boundary](../db-boundary/SKILL.md). Never
  "fix" a boundary finding by doing the protected work differently.
- Fix Critical issues immediately
- Fix Important issues before proceeding
- Note Minor issues for later
- Push back if the reviewer is wrong (with reasoning)

## Reviewing the Human's Database Work

The template above is for AI-authored changes, where any protected change is
a violation. When the human asks for a review of database work *they* wrote,
or explicitly delegated protected work for a branch, the boundary check is
replaced by a best-practices review: use the
[postgres-review](../postgres-review/SKILL.md) skill in the main session,
or hand a reviewer subagent that skill's path plus the specific rule files
that apply. The reviewer names rules and failures and does not supply fixes
unless the human has asked for them.

## Common Rationalizations

| Excuse | Reality |
|--------|---------|
| "I'll just review the diff myself instead of dispatching a reviewer" | Reviewing inline burns the context you need to keep driving. Dispatch a reviewer: the diff lives in its context, only findings come back. |
| "The reviewer needs my whole session history" | Hand it precisely crafted context, never your session's history. |
| "The boundary check is redundant, the implementer knew the rule" | The implementer's context is gone. The reviewer is the only independent check that the rule held. |

## Red Flags

**Never:**
- Skip review because "it's simple"
- Ignore Critical issues
- Proceed with unfixed Important issues
- Argue with valid technical feedback
- Resolve a BOUNDARY finding by reimplementing the protected change

**If reviewer wrong:**
- Push back with technical reasoning
- Show code/tests that prove it works
- Request clarification

See template at: [code-reviewer.md](code-reviewer.md)
