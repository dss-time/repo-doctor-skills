---
name: documentation-sync
description: "Use when a confirmed code, API or configuration change needs matching README, examples or changelog updates. Do NOT use for implementing behavior or drafting an unrelated report. 中文触发：根据已确认实现同步受影响的文档；代码改了，把文档也对一下；README 里的用法过时了，更新一下"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Documentation Sync

**Before editing:** Inspect Git status and the target diff. Skip Change Guard for read-only tasks and clean, low-risk edits. Require a scoped baseline for overlapping user edits, public API or contract changes, protected paths, explicit preservation of existing edits within a restricted task, or other material scope risks. File count alone is insufficient.

With shell and local diagnostic writes permitted, reuse a valid baseline for this task, worktree and scope or run `node "<this Skill's absolute directory>/references/change-guard-entry.mjs" begin --root "<worktree>" --id <task-id> --scope <authorized-path> --json` before the first write, including tests. Repeat --scope per path. This bundled entry works offline without a global CLI. Confirm baseline_created for a new baseline or baseline_available via status for reuse. Apply command preflight before tests or builds. For a scoped Guard, run the approved test once via this entry with `verify --root "<worktree>" --id <task-id> --json -- <executable> [args...]` or workflow verify. After the final write and any verification, run the same entry with `check --root "<worktree>" --id <task-id> --json`. Inspect findings. Only a current passed verification counts. Follow [workspace safety](references/user-workspace-safety.en.md) §4 for reuse and fallback. Git diff alone cannot establish Guard coverage.

Synchronize affected documentation with confirmed implementation, configuration, API, or behavior changes. Modify documentation only.

## Boundary

- Require confirmed implementation evidence, configuration, specification, or diff. Do not document planned behavior as shipped behavior.
- For a user-identified typo in one named document, the visible text and exact correction are sufficient evidence: edit only that file, run at most one targeted check, and stop without a broader documentation inventory.
- Modify only documentation and documentation-owned examples by default. Do not change production code, tests, configuration, dependencies, or behavior.
- If implementation appears wrong or contradicts the confirmed specification, report a blocker instead of changing business code.
- Preserve each document's language, structure, terminology, links, formatting, and local style.
- Do not rewrite unrelated sections or invent commands, parameters, return values, versions, compatibility claims, or migration steps.
- Before any validation command, inspect its definition, package-manager lifecycle hooks and transitive scripts. Do not run commands that access the network, install dependencies, change files outside the authorized documentation scope, migrate data, deploy, publish, access production, perform unsafe deletion, or have unknown side effects. Mark the affected check `Blocked`, explain why, and continue independent authorized work. A command's name does not establish safety.

## Workflow

1. Establish the documentation basis from the confirmed diff, code, configuration, API contracts, tests, and release scope.
2. Search references to changed names, commands, parameters, outputs, configuration keys, versions, deprecations, and examples.
3. Classify affected README, API docs, configuration guides, examples, migration guides, CHANGELOG entries, and release notes as update, verify-only, or not affected.
4. For every update, map the statement to repository evidence and preserve the surrounding document's language and style.
5. Synchronize commands, parameters, return values, compatibility, deprecation, migration sequence, and examples only when evidence confirms them.
6. Make the smallest documentation-only edits. Keep unrelated prose and formatting unchanged.
7. Run available repository-provided documentation, link, formatting, or example checks only after the command preflight above and within user authorization. Prefer read-only checks; write-mode formatters require authorization for every affected path. Do not invent missing commands or report blocked/unrun checks as passed.
8. Check links, code fences, versions, terminology, and cross-document consistency manually when no tool exists.
9. Report updated files, evidence, validation, intentionally unchanged files, blockers, and documentation that may still be stale.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

# Output Contract

1. Change basis and evidence
2. Updated documentation files
3. Content synchronized in each file
4. Files not updated and reasons
5. Implementation contradictions or blockers
6. Validation commands and results
7. Documentation that may still be stale

Separate confirmed documentation changes from assumptions. List only commands actually run.

When relevant, briefly state preserved authorization/business behavior, existing-data update evidence, validation target/isolation or unrun reason, and preexisting/concurrent edit protection. Unresolved safety gaps or edit conflicts keep affected work blocked/partial. Omit inapplicable fields and retain deferred-verification status.
