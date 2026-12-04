---
name: safe-refactoring
description: "Refactor existing code in small, behavior-preserving steps within an explicitly authorized scope after confirming characterization or regression coverage. Use when improving internal structure, readability, or modularity without changing externally observable behavior; use safe-fix-implementation for bug fixes, feature-implementation for new behavior, and architecture-deepening-analysis for read-only architectural option comparison. 中文触发：在测试保护下按小步执行行为等价的安全重构"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Safe Refactoring

Improve internal code structure within an explicitly authorized scope while strictly preserving externally observable behavior.

Read [execution boundaries](references/execution-boundaries.en.md), [workspace safety](references/user-workspace-safety.en.md), and matching sections of [language safety](references/language-security-boundaries.en.md). When a dirty worktree or broader scope needs baseline tracking, use the bundled Change Guard helper `references/change-guard-entry.mjs`.

## Workflow

1. **Lock scope and behavioral invariants**: Confirm the authorized target files, public interfaces, error semantics, and side effects that must remain unchanged. Inspect preexisting dirty edits and never overwrite unrelated user work.
2. **Verify the safety net first**: Run the existing focused tests, typecheck, or contract checks covering the target behavior before editing.
   - If critical behavior has no test coverage, pause and establish characterization tests first (or record explicit user deferral) before refactoring.
   - Never refactor blindly on top of failing baseline tests without separating defect diagnosis from structural cleanup.
3. **Apply small, behavior-preserving steps**: Make one reversible structural improvement at a time (extract function/module, eliminate duplication, clarify control flow, tighten types).
   - Do not mix bug fixes, new features, dependency upgrades, or unrelated formatting changes into the refactor.
   - Preserve public signatures, serialized formats, and error contracts unless an API change was separately planned and authorized.
4. **Re-verify after changes**: Re-run the real focused test, typecheck, and lint commands after refactoring. If any observed behavior changes unexpectedly, revert the step and isolate the cause rather than weakening tests.
5. **Final Change Guard check**: Confirm only authorized files changed and summarize preserved invariants, structural improvements, actual verification commands/results, and any remaining unverified scope.

## Completion and Stop Conditions

- Complete when the authorized structural improvements are applied, all observed checks pass with preserved behavior, and no unrelated files were modified.
- Stop and report blocked status if characterization coverage is missing on high-risk behavior, scope expands beyond authorized files, or tests fail due to an unintended behavior change.

# Output Format

1. **Refactored Scope & Structural Changes**: Exact modified files and concise summary of structural improvements.
2. **Preserved Invariants**: Public interfaces, error semantics, and behaviors verified unchanged.
3. **Verification Evidence**: Exact commands run and observed results (or explicit `verification_deferred` / unverified scope when checks could not run).
4. **Residual Risks / Follow-ups**: Omit if none.
