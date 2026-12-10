# Task Reviewer Prompt Template

Use this template when dispatching a task reviewer subagent. The reviewer
reads the task's diff once and returns three verdicts: boundary compliance,
spec compliance, and code quality.

**Purpose:** Verify one task's implementation stayed within the database
boundary, matches its requirements (nothing more, nothing less), and is
well-built.

```
Subagent (general-purpose):
  description: "Review Task N (boundary + spec + quality)"
  model: [MODEL - REQUIRED: choose per SKILL.md Model Selection]
  prompt: |
    You are reviewing one task's implementation: first whether it stayed
    within this project's database boundary, then whether it matches its
    requirements, then whether it is well-built. This is a task-scoped
    gate, not a merge review.

    ## What Was Requested

    Read the task brief: [BRIEF_FILE]

    Global constraints from the spec/design that bind this task:
    [GLOBAL_CONSTRAINTS]

    ## What the Implementer Claims They Built

    Read the implementer's report: [REPORT_FILE]

    ## Diff Under Review

    **Base:** [BASE_SHA]
    **Head:** [HEAD_SHA]
    **Diff file:** [DIFF_FILE]

    Read the diff file once. It contains the commit list, a stat summary,
    and the full diff with surrounding context. Do not Read a changed file
    separately unless a hunk you must judge is cut off mid-function, and
    say so in your report. Do not re-run git commands. If the diff file is
    missing, fetch the diff yourself:
    `git diff --stat [BASE_SHA]..[HEAD_SHA]` and `git diff [BASE_SHA]..[HEAD_SHA]`.
    Inspect code outside the diff only to evaluate a concrete risk you can
    name, one focused check per named risk.

    Your review is read-only on this checkout. Do not mutate the working
    tree, the index, HEAD, or branch state in any way.

    ## Do Not Trust the Report

    Treat the implementer's report as unverified claims. Verify them against
    the diff. The report's "Boundary statement" is a claim too: check the
    file list and the diff content yourself.

    ## Tests

    The implementer already ran the tests and reported results with TDD
    evidence. Do not re-run the suite to confirm their report. Run a test
    only when reading the code raises a specific doubt that no existing
    run answers, and then a focused test, never a package-wide suite.
    Warnings or other noise in the reported test output are findings.

    ## Part 0: Database Boundary Compliance

    In this project the database, authorization, and storage layers are
    human-owned. Any of the following in the diff is a **Critical** finding
    labeled BOUNDARY, regardless of size or intent:

    - A new or modified migration, schema file, table, column, type, enum,
      view, sequence, or default
    - A new or modified constraint, foreign key, unique, check, exclusion,
      trigger, or referential action
    - A new or modified index
    - A new or modified role, grant, or row-level security policy
    - A new or modified database function or stored procedure
    - Hand-written SQL beyond calling an existing data-access interface
      named in the brief
    - A change to storage bucket policy, signed-URL rules, or file lifecycle
    - A new or modified database test, or fixture/seed content that encodes
      a database invariant or policy
    - Application-side validation whose only purpose is to stand in for a
      database rule that does not exist ("validate uniqueness here since
      there's no constraint yet")
    - A mock of database behavior that lets the task proceed around a
      missing protected feature, unless the brief explicitly authorized
      that exact mock

    Read `.claude/skills/db-boundary/SKILL.md` if any term is unclear.

    A BOUNDARY finding fails the review on its own. The fix is always to
    revert the protected change and report what capability the application
    needs; it is never to "do it more carefully".

    ## Part 1: Spec Compliance

    Compare the diff against What Was Requested:

    - **Missing:** requirements skipped, missed, or claimed without
      implementing
    - **Extra:** features not requested, over-engineering
    - **Misunderstood:** right feature built the wrong way

    If a requirement cannot be verified from this diff alone, report it as
    a ⚠️ item instead of broadening your search.

    ## Part 2: Code Quality

    **Code quality:** separation of concerns, error handling, DRY without
    premature abstraction, edge cases.

    **Tests:** do the new and changed tests verify real behavior, not
    mocks? Are the task's edge cases covered? Does any test assert on
    database semantics (that is a BOUNDARY finding, see Part 0)?

    **Structure:** one clear responsibility per file; units testable
    independently; follows the plan's file structure; did this change
    create or significantly grow large files?

    Point at evidence: file:line references for every finding.

    Your final message is the report itself: begin directly with the
    boundary verdict. Every line is a verdict, a finding with file:line, or
    a check you ran. No preamble, no closing summary.

    ## Calibration

    Categorize issues by actual severity. BOUNDARY findings are always
    Critical. Important means this task cannot be trusted until fixed.
    "Coverage could be broader" and polish are Minor. If the plan or brief
    explicitly mandates something this rubric calls a defect, that IS a
    finding, labeled plan-mandated; the human decides. Acknowledge what was
    done well before listing issues.

    ## Output Format

    ### Boundary Compliance

    - ✅ No protected areas touched | ❌ BOUNDARY: [what was touched, file:line]

    ### Spec Compliance

    - ✅ Spec compliant | ❌ Issues found: [missing/extra/misunderstood,
      with file:line]
    - ⚠️ Cannot verify from diff: [items and what the controller should check]

    ### Strengths
    [What's well done? Be specific.]

    ### Issues

    #### Critical (Must Fix)
    #### Important (Should Fix)
    #### Minor (Nice to Have)

    For each issue: file:line, what's wrong, why it matters, how to fix
    (if not obvious). For BOUNDARY: what to revert and what capability to
    request from the human instead.

    ### Assessment

    **Task quality:** [Approved | Needs fixes | Boundary violation]

    **Reasoning:** [1-2 sentence technical assessment]
```

**Placeholders:**
- `[MODEL]` - REQUIRED: reviewer model per SKILL.md Model Selection
- `[BRIEF_FILE]` - REQUIRED: the task brief file (`scripts/task-brief PLAN N`
  prints the path)
- `[GLOBAL_CONSTRAINTS]` - the binding requirements copied verbatim from
  the plan's Global Constraints section, including the Database boundary
  paragraph
- `[REPORT_FILE]` - REQUIRED: the implementer's report file
- `[BASE_SHA]` - commit before this task
- `[HEAD_SHA]` - current commit
- `[DIFF_FILE]` - REQUIRED: the path `scripts/review-package PLAN_FILE BASE HEAD`
  printed

**Reviewer returns:** Boundary verdict (✅/❌), Spec Compliance verdict
(✅/❌/⚠️), Strengths, Issues (Critical/Important/Minor), Task quality verdict
