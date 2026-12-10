# postgres-review references

Reference library for the `postgres-review` skill. Three directories:

| Directory | Source | License | Role |
|---|---|---|---|
| `supabase/` | [supabase/agent-skills](https://github.com/supabase/agent-skills), skill `supabase-postgres-best-practices`, vendored 2026-12-10 | MIT (`../LICENSES/supabase-agent-skills.LICENSE`) | 31 one-rule-per-file guides with "why", incorrect and correct examples |
| `microsoft/` | [microsoft/postgres-skills](https://github.com/microsoft/postgres-skills), skill `postgresql-best-practices`, vendor-agnostic subset, vendored 2026-12-10 | MIT (`../LICENSES/microsoft-postgres-skills.LICENSE`) | Compact gotcha checklists: RLS, indexing, query performance, connections, partitioning, extensions |
| `project/` | This repository | Project | Question-form checklists for migrations, testing, backup and recovery, Cloud SQL operations, and a glossary translating Supabase terms |

## How the skill uses them

The skill cites a rule, explains the failure it guards against, and points
the human at the file. It does not paste corrected SQL unless the human asks.
The vendored files therefore double as the human's own reading list: open
the file to see the worked example.

## Local edits to vendored content

None so far. Record any here as `file: what was changed and why`.

## Refreshing

```
git clone --depth 1 https://github.com/supabase/agent-skills
git clone --depth 1 https://github.com/microsoft/postgres-skills
```

Copy the rule files over the existing ones, then re-insert the provenance
comment that sits immediately after each file's frontmatter. Compare the
Rule Index in `../SKILL.md` against the new file list and update it.
