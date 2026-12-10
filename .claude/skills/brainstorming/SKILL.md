---
name: brainstorming
description: Use before creating features, adding functionality, or modifying behavior - explores intent and requirements through one-question-at-a-time dialogue, then splits the design into a human-owned database half and an AI-implementable half before any plan is written
---

# Brainstorming Ideas Into Designs

Help turn ideas into fully formed designs and specs through natural
collaborative dialogue, while keeping the database, authorization, and
storage design in the human's hands.

Start by understanding the current project context, then ask questions one
at a time to refine the idea. Once you understand what you're building,
present the design, split it along the [db-boundary](../db-boundary/SKILL.md),
and get user approval.

<HARD-GATE>
Do NOT invoke any implementation skill, write any code, scaffold any
project, or take any implementation action until you have presented a
design and the user has approved it. This applies to EVERY project
regardless of perceived simplicity.
</HARD-GATE>

<HARD-GATE>
Do NOT propose a schema, table, column, constraint, index, policy, SQL
statement, migration sequence, or storage access rule during brainstorming,
even as an illustrative example. Name the *requirement* the application has
and leave the design to the human. Ask for their reasoning and proposed
approach before reviewing it.
</HARD-GATE>

## Anti-Pattern: "This Is Too Simple To Need A Design"

Every project goes through this process. A todo list, a single-function
utility, a config change - all of them. "Simple" projects are where
unexamined assumptions cause the most wasted work. The design can be short
(a few sentences for truly simple projects), but you MUST present it and get
approval.

## Checklist

You MUST create a task for each of these items and complete them in order:

1. **Explore project context** - check files, docs, recent commits, and
   especially the existing schema, data-access layer, and database tests
2. **Ask clarifying questions** - one at a time, understand purpose,
   constraints, success criteria
3. **Propose 2-3 approaches** - with trade-offs and your recommendation,
   for the *application* design only
4. **Present design** - in sections scaled to their complexity, get user
   approval after each section
5. **Split along the boundary** - produce the Protected / Implementable
   split (below) and run the db-boundary inventory check
6. **Raise learning opportunities** - for each protected item, in the
   CLAUDE.md format (opportunity, objective, challenge, evidence)
7. **Write design doc** - save to `docs/specs/YYYY-MM-DD-<topic>-design.md`
   (do not commit; the user commits)
8. **Spec self-review** - quick inline check for placeholders,
   contradictions, ambiguity, scope
9. **User reviews written spec** - ask user to review the spec file before
   proceeding
10. **Hand off** - if the protected half is non-empty, stop and wait for the
    human to build it. Only when every protected dependency is present does
    this skill transition to writing-plans.

## Process Flow

```dot
digraph brainstorming {
    "Explore project context" [shape=box];
    "Ask clarifying questions" [shape=box];
    "Propose 2-3 approaches" [shape=box];
    "Present design sections" [shape=box];
    "User approves design?" [shape=diamond];
    "Split: protected vs implementable" [shape=box];
    "Write design doc" [shape=box];
    "Spec self-review" [shape=box];
    "User reviews spec?" [shape=diamond];
    "Protected half empty?" [shape=diamond];
    "Halt: database requirements request" [shape=box, style=filled, fillcolor="#ffe0b2"];
    "Human builds protected half" [shape=box, style=dashed];
    "Invoke writing-plans skill" [shape=doublecircle];

    "Explore project context" -> "Ask clarifying questions";
    "Ask clarifying questions" -> "Propose 2-3 approaches";
    "Propose 2-3 approaches" -> "Present design sections";
    "Present design sections" -> "User approves design?";
    "User approves design?" -> "Present design sections" [label="no, revise"];
    "User approves design?" -> "Split: protected vs implementable" [label="yes"];
    "Split: protected vs implementable" -> "Write design doc";
    "Write design doc" -> "Spec self-review";
    "Spec self-review" -> "User reviews spec?";
    "User reviews spec?" -> "Write design doc" [label="changes requested"];
    "User reviews spec?" -> "Protected half empty?" [label="approved"];
    "Protected half empty?" -> "Invoke writing-plans skill" [label="yes"];
    "Protected half empty?" -> "Halt: database requirements request" [label="no"];
    "Halt: database requirements request" -> "Human builds protected half";
    "Human builds protected half" -> "Protected half empty?" [label="re-run inventory"];
}
```

**The terminal state is invoking writing-plans, or halting with a database
requirements request.** Do NOT invoke frontend-design or any other
implementation skill from here.

## The Process

**Understanding the idea:**

- Check out the current project state first (files, docs, recent commits).
  Read the schema, migrations, and data-access layer so you know what
  already exists.
- Before asking detailed questions, assess scope: if the request describes
  multiple independent subsystems, flag this immediately. Don't spend
  questions refining details of a project that needs to be decomposed first.
- If the project is too large for a single spec, help the user decompose
  into sub-projects. Then brainstorm the first sub-project through the
  normal design flow.
- For appropriately-scoped projects, ask questions one at a time to refine
  the idea
- Prefer multiple choice questions when possible, but open-ended is fine too
- Only one question per message
- Focus on understanding: purpose, constraints, success criteria

**Exploring approaches:**

- Propose 2-3 different approaches with trade-offs for the application
  design: components, interaction, client state, API shape
- Present options conversationally with your recommendation and reasoning
- YAGNI ruthlessly
- Where an approach depends on how data is modeled or protected, say so as
  a dependency ("this approach needs the app to be able to X") and ask the
  human how they would approach it. Do not fill in the answer.

**Presenting the design:**

- Present in sections scaled to complexity: a few sentences if
  straightforward, up to 200-300 words if nuanced
- Ask after each section whether it looks right so far
- Cover: architecture, components, data flow, error handling, testing
- For data flow, describe what the application sends and expects back
  through the data-access interface. Do not describe storage.
- For testing, cover only application-level tests. List database testing
  needs as questions for the human (what invariant, what authorization
  expectation, what failure case), not as test designs.

**Design for isolation and clarity:**

- Break the system into smaller units that each have one clear purpose,
  communicate through well-defined interfaces, and can be understood and
  tested independently
- The data-access interface is one such boundary. Define what the
  application needs from it; the human defines what sits behind it.

**Working in existing codebases:**

- Explore the current structure before proposing changes. Follow existing
  patterns.
- Include targeted improvements where existing code problems affect the
  work. Don't propose unrelated refactoring.

## The Protected / Implementable Split

After the design is approved, run the inventory check from db-boundary and
write this section into the spec:

```markdown
## Ownership Split

### Protected (human-owned)
For each item: the application requirement in behavioral terms, and whether
it is present, missing, or unclear in the repository today.

1. <requirement> - present at <path> | missing | unclear (<what you checked>)

### Implementable (AI-owned)
Work that depends only on present protected items, or on an agreed
interface / clearly labeled mock.

1. <unit> - depends on: <protected items by number, or "none">

### Learning opportunities
For each missing or unclear protected item:
- **Opportunity:** ...
- **Learning objective:** ...
- **Challenge:** ...
- **Evidence of success:** ...
- **Start here:** a rule file or checklist from the postgres-review
  library (`.claude/skills/postgres-review/references/...`) and the
  matching PostgreSQL manual topic
```

If the protected half contains any *missing* or *unclear* item, the spec is
complete but implementation planning does not begin. Produce the
halt-and-ask output from db-boundary and wait.

## After the Design

**Documentation:**

- Write the validated design (spec) to `docs/specs/YYYY-MM-DD-<topic>-design.md`
  (user preferences for spec location override this default)
- Do not commit. Report "written to <path>" and let the user commit.

**Spec Self-Review:**

1. **Placeholder scan:** Any "TBD", "TODO", incomplete sections, or vague
   requirements? Fix them.
2. **Internal consistency:** Do any sections contradict each other?
3. **Scope check:** Focused enough for a single plan, or needs decomposition?
4. **Ambiguity check:** Could any requirement be read two ways? Pick one.
5. **Boundary check:** Does any sentence in the spec propose a schema,
   constraint, policy, index, SQL, migration, or storage rule? Replace it
   with the behavioral requirement.

Fix any issues inline. No need to re-review.

**User Review Gate:**

> "Spec written to `<path>`. Please review it and let me know if you want
> changes. The Ownership Split lists <N> protected items that are missing
> or unclear; implementation planning waits on those."

Wait for the user's response. If they request changes, make them and re-run
the self-review. Only proceed once the user approves.

**Implementation:**

- If the protected half is empty (everything present): invoke the
  writing-plans skill.
- Otherwise: stop. When the human says the protected work is in place,
  re-run the inventory check against the repository (do not take the claim
  on faith; look at the migrations, schema, and tests), update the spec's
  Ownership Split, and then invoke writing-plans.
