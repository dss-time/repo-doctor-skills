---
name: architecture-deepening-analysis
description: "Explicit-invocation, read-only analysis of evidence-backed architecture friction and migratable, reversible deepening options after concrete caller or change evidence exists. Do not trigger for a simple refactor, judge by file size, create speculative abstractions, or write files. 中文触发：分析架构摩擦并比较可迁移、可回滚的改进方案"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (explicit invocation only). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Architecture Deepening Analysis

Architecture friction is credible when callers, changes, or tests repeatedly pay for knowledge a module should contain.

## Output modes

- `fast`: top candidate, evidence, risk, recommendation, and next Skill.
- `standard` (default): all qualified candidates with two or more options, migration, testing, and rollback.
- `audit`: `standard` plus complete scope, command ledger, rejected candidates, ADR evidence, uncertainty, and option scoring rationale.

Read `references/architecture-friction-checklist.en.md` only when evaluating candidates or producing audit evidence.

## Boundary and evidence

- This Skill analyzes and plans. It never performs a broad refactor, edits files, creates an ADR, or changes tests.
- Read repository instructions, domain terminology, relevant ADRs, callers, implementations, tests, and change history available within scope.
- Shell access permits only preflighted, non-destructive read-only discovery such as search, status, diff, log, and existing analysis commands with known side effects. Never install, migrate, deploy, publish, delete, switch branches, or mutate the working tree.
- Do not infer architecture quality from file size, directory shape, naming preference, or aesthetic neatness.
- Require concrete caller, change, duplication, defect, or test evidence. Do not create an abstraction for a hypothetical future caller.
- Treat personal style as a preference, not a defect. Existing ADRs constrain options until evidence justifies reopening them.
- If the user asks to directly rewrite a large area, stop and route through `requirements-clarification`, `change-impact-analysis`, `safe-change-plan`, and an explicitly authorized implementation workflow.

## Analysis dimensions

Examine interface size and required caller knowledge; how much complexity the implementation actually hides; responsibility leakage; domain-boundary clarity; repeated adaptation; scattered change; test-seam stability; whether deleting the module removes or merely transfers complexity; unnecessary abstractions; real use-case support; and relevant ADR constraints.

## Workflow

1. Define the architecture scope, decision need, and evidence threshold. Identify the callers or change history that motivated the analysis.
2. Read the minimum repository and domain context needed to understand responsibilities and constraints.
3. Map each candidate's interface, callers, implementation responsibility, adapters, test seams, recent change paths, and ADR constraints.
4. Record observed friction with file/line or commit evidence. Reject candidates supported only by size, taste, or one hypothetical use case.
5. Test the causal explanation: determine whether the interface exports knowledge that belongs behind it, whether repeated adaptations express the same rule, and whether deleting the abstraction removes or redistributes complexity.
6. Estimate impact across callers, compatibility, data, runtime, operations, tests, and ownership.
7. Develop at least two materially different design directions, including a conservative option when plausible. For each, describe what knowledge moves, what remains public, migration cost, testing approach, rollback, and risk.
8. Recommend one direction and explain why the alternatives are not selected. Do not conceal uncertainty or ADR conflict.
9. Provide an ordered migration that preserves runnable checkpoints, a test strategy at stable observable seams, and a rollback point for each material step.
10. Decide whether an ADR is required and recommend the next Skill. Do not write the ADR or execute the migration.

## Candidate completeness and stop conditions

Each reported candidate must include observed friction, code evidence, root cause, impact scope, at least two options, recommendation, rejection reasons, migration order, test strategy, rollback strategy, risk, ADR need, and next Skill.

Return `Blocked` when scope is undefined, callers cannot be inspected, essential ADRs are unavailable, or command safety is uncertain. Return `no qualified candidates` when evidence does not support a recommendation; do not manufacture one.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

Before editing user files or running test/build/diagnostic commands, read [user workspace safety](references/user-workspace-safety.en.md) and apply relevant sections. Read-only analysis/review uses it when assessing authorization/business invariants, existing-data update semantics, validation isolation or edit conflicts; preserve this Skill's own permissions.

# Output Contract

Lead with `status`, top recommendation or `no qualified candidates`, risk, and next Skill.

For every candidate include:

1. Observed friction
2. Code/commit/ADR evidence with tight locations
3. Root cause and confidence
4. Impact scope and affected callers
5. At least two materially different design options
6. Recommended option
7. Why other options are not selected
8. Ordered migration with runnable checkpoints
9. Test strategy at observable seams
10. Rollback strategy
11. Risk level
12. ADR requirement
13. Recommended next Skill

Audit mode also lists command evidence, rejected candidates, unknowns, and permission decisions. Do not include implementation edits.
