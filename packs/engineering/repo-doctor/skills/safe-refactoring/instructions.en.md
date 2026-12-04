# Safe Refactoring

Improve internal code structure within an explicitly authorized scope while strictly preserving externally observable behavior.

Read [execution boundaries](../../references/execution-boundaries.en.md), [workspace safety](../../references/user-workspace-safety.en.md), and matching sections of [language safety](../../references/language-security-boundaries.en.md). When a dirty worktree or broader scope needs baseline tracking, use the bundled Change Guard helper `../../references/change-guard-entry.mjs`.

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
