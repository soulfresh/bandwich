---
name: subagent-driven-development
description: Use when executing an implementation plan with independent tasks in the current session - fresh implementer subagent per task, boundary-aware task review after each, whole-branch review at the end; any BLOCKED-on-database report halts the plan and asks the human
---

# Subagent-Driven Development

Execute a plan by dispatching a fresh implementer subagent per task, a task
review (boundary + spec compliance + code quality) after each, and a broad
whole-branch review at the end.

**Why subagents:** You delegate tasks to specialized agents with isolated
context. By precisely crafting their instructions and context, you ensure
they stay focused. They never inherit your session's context or history,
which is exactly why every dispatch must carry the database boundary clause
itself. See [db-boundary](../db-boundary/SKILL.md).

**Core principle:** Fresh subagent per task + task review + broad final
review = high quality, fast iteration, and no silent crossing of the
boundary.

**Narration:** between tool calls, narrate at most one short line. The
ledger and the tool results carry the record.

**Continuous execution:** Do not pause to check in with your human partner
between tasks. The only reasons to stop are: a BLOCKED status you cannot
resolve, a database-boundary BLOCKED (always stops), ambiguity that
genuinely prevents progress, or all tasks complete.

## When to Use

```dot
digraph when_to_use {
    "Have implementation plan with Database Inventory?" [shape=diamond];
    "Tasks mostly independent?" [shape=diamond];
    "Stay in this session?" [shape=diamond];
    "subagent-driven-development" [shape=box];
    "executing-plans" [shape=box];
    "Go back to writing-plans / brainstorming" [shape=box];

    "Have implementation plan with Database Inventory?" -> "Tasks mostly independent?" [label="yes"];
    "Have implementation plan with Database Inventory?" -> "Go back to writing-plans / brainstorming" [label="no"];
    "Tasks mostly independent?" -> "Stay in this session?" [label="yes"];
    "Tasks mostly independent?" -> "Go back to writing-plans / brainstorming" [label="no - tightly coupled"];
    "Stay in this session?" -> "subagent-driven-development" [label="yes"];
    "Stay in this session?" -> "executing-plans" [label="no - parallel session"];
}
```

## The Process

```dot
digraph process {
    rankdir=TB;

    subgraph cluster_per_task {
        label="Per Task";
        "Dispatch implementer (./implementer-prompt.md, boundary clause included)" [shape=box];
        "Implementer asks questions?" [shape=diamond];
        "Answer questions, provide context" [shape=box];
        "Implementer implements, tests, commits, self-reviews" [shape=box];
        "BLOCKED on database boundary?" [shape=diamond];
        "HALT plan: database requirements request to human" [shape=box, style=filled, fillcolor="#ffe0b2"];
        "Generate review package, dispatch task reviewer (./task-reviewer-prompt.md)" [shape=box];
        "BOUNDARY finding?" [shape=diamond];
        "Revert protected change, then HALT plan" [shape=box, style=filled, fillcolor="#ffe0b2"];
        "Spec ✅ and quality approved?" [shape=diamond];
        "Finding conflicts with plan text?" [shape=diamond];
        "Ask human partner which governs" [shape=box];
        "Fix round R of 5: R≤3 resume implementer; R≥4 fresh implementer, more capable model" [shape=box];
        "Dispatch scoped re-review (./re-review-prompt.md)" [shape=box];
        "All findings addressed?" [shape=diamond];
        "R = 5?" [shape=diamond];
        "Adjudicate each open finding" [shape=box];
        "Any load-bearing finding?" [shape=diamond];
        "STOP: report BLOCKED to human partner" [shape=box];
        "Park findings in ledger with rulings" [shape=box];
        "Append completion to ledger, mark todo complete" [shape=box];
    }

    "Setup: branch check, ledger check, read plan, inventory re-check, pre-flight review" [shape=box];
    "More tasks remain?" [shape=diamond];
    "Dispatch final code reviewer (../requesting-code-review/code-reviewer.md)" [shape=box];
    "Final findings? ONE fix dispatch, one scoped re-review, adjudicate residuals" [shape=box];
    "Final review clean: delete this plan's workspace" [shape=box];
    "Verify full suite, report branch to human (no merge/push)" [shape=box style=filled fillcolor=lightgreen];

    "Setup: branch check, ledger check, read plan, inventory re-check, pre-flight review" -> "Dispatch implementer (./implementer-prompt.md, boundary clause included)";
    "Dispatch implementer (./implementer-prompt.md, boundary clause included)" -> "Implementer asks questions?";
    "Implementer asks questions?" -> "Answer questions, provide context" [label="yes"];
    "Answer questions, provide context" -> "Implementer implements, tests, commits, self-reviews";
    "Implementer asks questions?" -> "Implementer implements, tests, commits, self-reviews" [label="no"];
    "Implementer implements, tests, commits, self-reviews" -> "BLOCKED on database boundary?";
    "BLOCKED on database boundary?" -> "HALT plan: database requirements request to human" [label="yes"];
    "BLOCKED on database boundary?" -> "Generate review package, dispatch task reviewer (./task-reviewer-prompt.md)" [label="no"];
    "Generate review package, dispatch task reviewer (./task-reviewer-prompt.md)" -> "BOUNDARY finding?";
    "BOUNDARY finding?" -> "Revert protected change, then HALT plan" [label="yes"];
    "BOUNDARY finding?" -> "Spec ✅ and quality approved?" [label="no"];
    "Spec ✅ and quality approved?" -> "Append completion to ledger, mark todo complete" [label="yes"];
    "Spec ✅ and quality approved?" -> "Finding conflicts with plan text?" [label="no"];
    "Finding conflicts with plan text?" -> "Ask human partner which governs" [label="yes"];
    "Ask human partner which governs" -> "Fix round R of 5: R≤3 resume implementer; R≥4 fresh implementer, more capable model";
    "Finding conflicts with plan text?" -> "Fix round R of 5: R≤3 resume implementer; R≥4 fresh implementer, more capable model" [label="no"];
    "Fix round R of 5: R≤3 resume implementer; R≥4 fresh implementer, more capable model" -> "Dispatch scoped re-review (./re-review-prompt.md)";
    "Dispatch scoped re-review (./re-review-prompt.md)" -> "All findings addressed?";
    "All findings addressed?" -> "Append completion to ledger, mark todo complete" [label="yes"];
    "All findings addressed?" -> "R = 5?" [label="no"];
    "R = 5?" -> "Fix round R of 5: R≤3 resume implementer; R≥4 fresh implementer, more capable model" [label="no - next round"];
    "R = 5?" -> "Adjudicate each open finding" [label="yes - breaker trips"];
    "Adjudicate each open finding" -> "Any load-bearing finding?";
    "Any load-bearing finding?" -> "STOP: report BLOCKED to human partner" [label="yes"];
    "Any load-bearing finding?" -> "Park findings in ledger with rulings" [label="no"];
    "Park findings in ledger with rulings" -> "Append completion to ledger, mark todo complete";
    "Append completion to ledger, mark todo complete" -> "More tasks remain?";
    "More tasks remain?" -> "Dispatch implementer (./implementer-prompt.md, boundary clause included)" [label="yes"];
    "More tasks remain?" -> "Dispatch final code reviewer (../requesting-code-review/code-reviewer.md)" [label="no"];
    "Dispatch final code reviewer (../requesting-code-review/code-reviewer.md)" -> "Final findings? ONE fix dispatch, one scoped re-review, adjudicate residuals";
    "Final findings? ONE fix dispatch, one scoped re-review, adjudicate residuals" -> "Final review clean: delete this plan's workspace";
    "Final review clean: delete this plan's workspace" -> "Verify full suite, report branch to human (no merge/push)";
}
```

## Setup

Confirm you are on a feature branch. Never start implementation on `main`
without your human partner's explicit consent. If a worktree is wanted,
the human sets it up or asks for one.

**Plan preconditions.** The plan header must contain a **Database
Inventory** section and the **Database boundary** paragraph in Global
Constraints. If either is missing, stop: the plan did not pass the
writing-plans gate. Re-verify the inventory against the repository (each
named interface exists at the stated path) before dispatching Task 1.

Conversation memory does not survive compaction. Controllers that lost their
place have re-dispatched entire completed task sequences. Track progress in
a ledger file, not only in todos.

- Each plan owns a workspace: at skill start, run this skill's
  `scripts/sdd-workspace PLAN_FILE`. It prints the plan's git-ignored
  directory (`<repo-root>/.sdd/<plan-basename>/`), home to every artifact
  for THIS plan: ledger, briefs, reports, review packages. Another plan's
  directory is never yours to read or write.
- Check for this plan's ledger at `<workspace>/progress.md`. If its first
  line names your plan file, tasks with a `Task <N>: complete` line are
  DONE; resume at the first task without one. A task whose last line is a
  fix round is mid-loop: resume at the next round. A `HALTED (boundary)`
  line means the human owes protected work: re-run the inventory before
  resuming that task.
- Create the ledger with its identity as the first line:
  `# SDD ledger - plan: <plan file path>`.
- After compaction, trust the ledger and `git log` over your recollection.

Read the plan once, note its context, Database Inventory, and Global
Constraints, and create a todo per task.

Before dispatching Task 1, scan the plan once for conflicts:

- tasks that contradict each other or the Global Constraints
- tasks that touch a protected area (this should have been caught by the
  writing-plans boundary scan; if found, stop and return the plan)
- anything the plan mandates that the review rubric treats as a defect

Present everything you find as one batched question before execution
begins. If the scan is clean, proceed without comment.

## Model Selection

Use the least powerful model that can handle each role.

**Mechanical implementation tasks** (isolated functions, clear specs, 1-2
files, complete code in the brief): cheapest tier.

**Integration and judgment tasks** (multi-file coordination, pattern
matching, debugging): standard model.

**Architecture and design tasks**, and the final whole-branch review: most
capable available model.

**Review tasks**: scale to the diff's size and risk. Scoped re-reviews of
small fix diffs take a cheap-to-mid tier.

**Fix-loop escalation (rounds 4-5)**: at least one tier above the
implementer that got stuck.

**Always specify the model explicitly.** An omitted model inherits your
session's model.

**Turn count beats token price.** Use a mid-tier model as the floor for
reviewers and for implementers working from prose descriptions.

## The Task Loop

Everything you paste into a dispatch prompt, and everything a subagent
prints back, stays resident in your context. Hand artifacts over as files.

### 1. Dispatch the implementer

Record BASE (`git rev-parse HEAD`) before dispatching.

- **Task brief:** run this skill's `scripts/task-brief PLAN_FILE N`. It
  extracts the task's full text to a file and prints the path. Your
  dispatch contains: (1) one line on where this task fits; (2) the brief
  path, introduced as "read this first, it is your requirements"; (3)
  interfaces and decisions from earlier tasks the brief cannot know; (4)
  your resolution of any ambiguity in the brief; (5) the report-file path
  and report contract; (6) **the Database boundary section from
  [implementer-prompt.md](implementer-prompt.md), verbatim**. Never
  dispatch an implementer without (6). Never make a subagent read the
  whole plan file.
- **Report file:** `…/task-N-brief.md` → `…/task-N-report.md`.
- A dispatch prompt describes one task, not the session's history.
- If an earlier task parked a finding in this task's area, carry a pointer.
- Record the implementer's agent identity; fix rounds 1-3 resume it.
- Never dispatch multiple implementation subagents in parallel.

Template: [implementer-prompt.md](implementer-prompt.md)

### 2. Handle the report

**DONE:** Generate the review package (`scripts/review-package PLAN_FILE BASE HEAD`;
BASE is the commit you recorded, never `HEAD~1`), then dispatch the task
reviewer with the printed path.

**DONE_WITH_CONCERNS:** Read the concerns. If about correctness or scope,
address before review. If observations, note and proceed.

**NEEDS_CONTEXT:** Provide the missing context and re-dispatch.

**BLOCKED, on the database boundary:** This is the one blocker you never
route around. Do not re-dispatch with a more capable model, do not break
the task smaller, do not provide a "workaround" as context.

1. Append `Task <N>: HALTED (boundary) - <capability needed, one line>` to
   the ledger.
2. Produce the halt-and-ask output from db-boundary for your human partner,
   using the implementer's behavioral description of the need. Strip any
   schema or SQL wording the implementer may have let slip.
3. Note which remaining tasks do not depend on the missing capability. If
   any exist and the human agrees, continue with those; otherwise stop.
4. When the human reports the protected work is done, re-run the inventory
   against the repository, update the plan's Database Inventory table, and
   re-dispatch the halted task fresh.

**BLOCKED, any other reason:** Assess:
1. Context problem: provide context, re-dispatch with the same model
2. Reasoning problem: re-dispatch with a more capable model
3. Task too large: break it into pieces
4. Plan wrong: escalate to the human

Never ignore an escalation or force the same model to retry unchanged.

### 3. Review the task

Per-task reviews are task-scoped gates. Never skip the task review, and
never accept a report missing any of its three verdicts: boundary, spec
compliance, task quality.

- Hand the reviewer its diff as a file via `scripts/review-package`.
- **Reviewer inputs:** the brief file, the report file, the review package,
  and the global constraints that bind the task, including the Database
  boundary paragraph verbatim.
- Do not add open-ended directives without a concrete, task-specific reason.
- Do not ask a reviewer to re-run tests the implementer already ran.
- Do not pre-judge findings. If the prompt you are writing contains "do not
  flag" or "the plan chose", stop.

**A ❌ BOUNDARY verdict** ends the task immediately, regardless of other
findings. Dispatch one fix round whose only instruction is to revert the
protected change and re-run the covering tests; confirm the revert with a
scoped re-review; then handle as **BLOCKED, on the database boundary**
above. A BOUNDARY finding is never "fixed" by doing the protected work a
different way.

⚠️ "Cannot verify from diff" items: resolve each yourself before marking
the task complete. A confirmed gap enters the fix loop.

Template: [task-reviewer-prompt.md](task-reviewer-prompt.md)

### 4. The fix loop

Triggers on spec ❌, any Critical or Important finding, or a confirmed ⚠️.

Before the loop, two routes leave it immediately:

- Minor findings go to the ledger as `Task <N>: minor (deferred): <one-liner>`
  for the final review to triage. They never enter the loop.
- A plan-mandated finding, or one that conflicts with the plan's text, is
  the human's decision: present finding and plan text, ask which governs.

Everything else enters the loop. Five rounds maximum per task.

**Rounds 1-3:** resume the original implementer with the open findings
verbatim.

**Rounds 4-5:** dispatch a fresh implementer on a more capable model with
the brief path, report-file path, open findings, and the framing: "A prior
implementer attempted this task [N] times; you own it now. Read the report
file for what was tried." Include the Database boundary section again.

**Every round:** the implementer fixes, re-runs covering tests, appends a
fix report, returns the short contract. Confirm the fix report names the
covering tests, the command, and the output before dispatching the
re-review.

**The re-review is scoped.** `scripts/review-package PLAN_FILE FIX_BASE HEAD`
and [re-review-prompt.md](re-review-prompt.md). New Critical/Important
breakage in the fix diff joins the open list. Out-of-scope observations go
to the ledger.

**After each round:** `Task <N>: fix round <R>/5 (<X> addressed, <Y> open - <one-liners>; commits <a7>..<b7>)`

Never fix findings yourself in the controller session.

**The breaker.** After round 5, adjudicate each open finding:

- Reviewer wrong or contestable: park with a ruling.
- Real but nothing downstream builds on it: park, ruling says deferred.
- Real and load-bearing: STOP. `Task <N>: BLOCKED - <reason>`, report to
  the human with finding, plan text, and fix history.

Adjudicate only at the cap. Every adjudication is a ledger entry.

### 5. Complete the task

- `Task <N>: complete (commits <base7>..<head7>, review clean)`
- `Task <N>: complete (commits <base7>..<head7>, <K> parked)`

Mark the todo complete and move on.

## Final Review

`scripts/review-package PLAN_FILE MERGE_BASE HEAD` (MERGE_BASE = `git merge-base main HEAD`).
Dispatch on the most capable model using
[code-reviewer.md](../requesting-code-review/code-reviewer.md), which
includes the boundary check. Point it at the ledger's deferred-minor and
parked lines.

If findings return, dispatch ONE fix subagent with the complete list (with
the boundary section), then exactly one scoped re-review. Adjudicate
residuals as in the breaker. A BOUNDARY finding at this stage is handled
exactly as in the task loop: revert, then halt to the human.

## Finish

When the final review is clean:

1. Use the verification-before-completion skill: run the full suite and
   read the output before claiming anything.
2. Delete this plan's workspace (`rm -rf <workspace>`). Sibling directories
   belong to other plans.
3. Report to your human partner: branch name, commit range, test summary,
   any parked findings, and any protected work that was requested along
   the way. **Do not merge, push, rebase, or open a pull request.** The
   human reviews the branch and decides.

## Common Rationalizations

| Excuse | Reality |
|--------|---------|
| "The implementer can just add the column, it's one line" | One line of schema is the human's one line. BLOCKED on boundary halts the plan. |
| "I'll give the implementer a workaround so we can keep moving" | A workaround for a missing protected feature is a protected decision made by AI. Halt and ask. |
| "The boundary clause is long, I'll summarize it in the dispatch" | The subagent has no other source for the rule. Verbatim, every time. |
| "Close enough on spec compliance" | Reviewer found gaps = not done. Fix or hit the cap and adjudicate. |
| "I'll fix it myself, dispatching is overhead" | Controller fixes pollute your context and skip review. |
| "One more round will converge" | Past the cap, the failure is structural. Adjudicate and route. |
| "This finding is obviously wrong, I'll drop it" | Adjudicate only at the cap; every ruling is a ledger entry. |
| "The fix was small, skip the re-review" | Unreviewed fixes are how regressions land. |
| "Ledger bookkeeping is overhead" | The ledger is what survives compaction. |

## Example: Boundary Halt

```
Task 3: Setlist reorder persistence

[Run task-brief for Task 3; dispatch implementer with brief, report path,
 context, and the boundary section]

Implementer: Status: BLOCKED
  The brief asks me to persist the new song order via
  setlistRepository.reorder(). That method does not exist; the repository
  only exposes list() and addSong(). Implementing it would mean writing the
  update query. The application needs to be able to atomically save a new
  ordering of songs for one setlist.

[Ledger: Task 3: HALTED (boundary) - atomically save a new song ordering for a setlist]

You → human:
  ## Database requirements needed before this work can proceed
  ### Needed
  1. The app must be able to save a complete new ordering of the songs in
     one setlist, such that a concurrent save by another member cannot
     leave the setlist half-updated.
  ### What I can build meanwhile
  - Task 4 (reorder UI with optimistic local state) depends only on
    setlistRepository.list(), which exists. I can continue with it against
    the real interface and leave the save call as a labeled TODO that
    calls the interface you define.
  ### Questions for you
  - Should the UI treat a failed save as "revert to server order" or
    "keep local order and retry"? This changes Task 4's error state.

  Learning opportunity:
  - Opportunity: reorder is a multi-row update that must not interleave
    with another member's reorder.
  - Learning objective: transactions and concurrency; data integrity for
    ordered collections.
  - Challenge: decide where the ordering invariant lives and how two
    concurrent reorders should resolve.
  - Evidence of success: a test that runs two reorders concurrently against
    a real PostgreSQL instance and shows the final state is one of the two
    complete orderings, never a mix.
```
