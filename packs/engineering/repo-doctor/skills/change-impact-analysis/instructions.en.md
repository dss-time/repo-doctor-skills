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

Read [execution boundaries](../../references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](../../references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

Before editing user files or running test/build/diagnostic commands, read [user workspace safety](../../references/user-workspace-safety.en.md) and apply relevant sections. Read-only analysis/review uses it when assessing authorization/business invariants, existing-data update semantics, validation isolation or edit conflicts; preserve this Skill's own permissions.

For relevant changes, identify authorization/business invariants to preserve, existing-data omission/clear/replacement and concurrency semantics, actual validation targets/effects, and current file baselines or conflicting edits. State missing evidence before proposing affected writes or executable checks.
