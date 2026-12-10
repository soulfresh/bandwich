---
name: executing-plans
description: Use when you have a written implementation plan to execute inline in this session with review checkpoints - stops and asks whenever a task would require a database, authorization, or storage change
---

# Executing Plans

## Overview

Load plan, review critically, execute all tasks, report when complete.

**Announce at start:** "I'm using the executing-plans skill to implement this plan."

**Note:** If subagents are available, prefer the subagent-driven-development
skill: it keeps each task's context isolated and adds a per-task review.

## The Process

### Step 1: Load and Review Plan
1. Confirm you are on a feature branch. Never start implementation on
   `main` without the user's explicit consent.
2. Read the plan file.
3. Confirm the plan header contains a **Database Inventory** section and
   the **Database boundary** paragraph in Global Constraints. If either is
   missing, the plan was not written through this project's writing-plans
   skill: stop and ask the user before proceeding.
4. Re-verify the Database Inventory against the repository. Each listed
   interface must exist at the stated path. If one is missing, stop and
   report, following [db-boundary](../db-boundary/SKILL.md).
5. Review critically. Identify questions or concerns about the plan,
   including any task that appears to touch a protected area.
6. If concerns: raise them with your human partner before starting.
7. If no concerns: create todos for the plan items and proceed.

### Step 2: Execute Tasks

For each task:
1. Mark as in_progress
2. Follow each step exactly (plan has bite-sized steps), using the
   test-driven-development skill for the red-green cycle
3. Run verifications as specified
4. Mark as completed

### Step 3: Complete Development

After all tasks complete and verified:
- Use the verification-before-completion skill: run the full suite and
  confirm the output before claiming success
- Use the requesting-code-review skill for a whole-branch review
- Report the branch state to the user. Do not merge, push, or open a pull
  request unless the user asks.

## When to Stop and Ask for Help

**STOP executing immediately when:**
- A task cannot be completed without creating or changing a schema,
  constraint, migration, index, policy, grant, role, database function,
  raw SQL, storage rule, transaction strategy, or database test. Do not
  work around it in an ORM, helper, fixture, or seed. Produce the
  halt-and-ask output from db-boundary.
- You hit a blocker (missing dependency, test fails, instruction unclear)
- The plan has critical gaps preventing starting
- You don't understand an instruction
- Verification fails repeatedly

**Ask for clarification rather than guessing.**

## When to Revisit Earlier Steps

**Return to Review (Step 1) when:**
- Partner updates the plan based on your feedback
- Partner reports that protected work is now in place (re-run the
  inventory; do not take it on faith)
- Fundamental approach needs rethinking

**Don't force through blockers.** Stop and ask.

## Remember
- Review plan critically first
- Follow plan steps exactly
- Don't skip verifications
- Reference skills when plan says to
- Stop when blocked, don't guess
- The database boundary is a blocker, not an obstacle to route around
- Never start implementation on main/master without explicit user consent
