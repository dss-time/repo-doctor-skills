---
name: change-impact-analysis
description: "Use when a proposed edit, rename or removal needs an assessment of affected callers and compatibility. Do NOT use for a specific API contract review or to implement the edit. 中文触发：分析变更影响、依赖关系、兼容性与验证范围；改这儿会影响谁；这个字段换名会弄坏哪里"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Change Impact Analysis

Use this skill before modifying, moving, renaming, deleting, or redesigning shared code.

## Safety Boundary

- Analyze before editing.
- Do not modify files by default.
- Do not assume no references exist without searching.
- Treat public interfaces as compatibility-sensitive.

## Workflow

1. Identify the proposed change target. For an existing diff, reuse its changed paths and any Change Guard labels to seed the search. Establish owning modules from the project layout, package exports and project configuration. Use an existing dependency index or coverage map when it covers the target.
2. Search imports, calls, re-exports, dynamic references, route references, config usage, tests, documentation, package exports, and CI usage.
3. Determine whether the target is a public interface.
4. Classify blast radius and compatibility requirements. Distinguish verified callers, path-based candidates and unresolved references. Choose relevant API, data or permission checks from actual call paths and configuration. Static evidence identifies what to verify at runtime.
5. Identify behavior that must be preserved (including any matching path invariants in `.repo-doctor/scars.json` when present).
6. Recommend the smallest safe change plan.

## Anti-Patterns to Avoid

- **Literal-grep blind spot**: assuming zero callers from one symbol search while missing re-exports, dynamic string/config lookups, serialized payloads, or CI scripts.
- **Flat blast-radius scoring**: treating an internal private helper and an exported SDK/HTTP/database contract as equal compatibility risk.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

Before editing user files or running test/build/diagnostic commands, read [user workspace safety](references/user-workspace-safety.en.md) and apply relevant sections. Read-only analysis/review uses it when assessing authorization/business invariants, existing-data update semantics, validation isolation or edit conflicts; preserve this Skill's own permissions.

For relevant changes, identify authorization/business invariants to preserve, existing-data omission/clear/replacement and concurrency semantics, actual validation targets/effects, and current file baselines or conflicting edits. State missing evidence before proposing affected writes or executable checks.

# Output Format

1. Change target
2. Current responsibility
3. References and dependencies
4. Risk level
5. Affected behavior
6. Tests needed before changing
7. Minimum safe change plan
8. Unsafe actions to avoid
9. Validation commands
10. Final decision
