# Scan and Fix

Load the [guarded workflow](../../references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, perform a read-only repository scan. Rank observed issues by severity and give each a path, evidence, impact and proposed scope. Keep suspected issues out of the automatic selection.

Use the [workspace checklist](../../references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](../../references/language-security-boundaries.en.md). Check matching `.repo-doctor/scars.json` invariants when present. Use the locked scope for the isolated fix. Run the independent verification stage and produce a PR receipt from observed results. Keep worktree paths, changed files and any remaining limitations explicit.

## Anti-Patterns to Reject

- **Cosmetic noise over real defects**: ranking style preferences or hypothetical abstractions ahead of reproducible runtime, data-integrity, or security bugs.
- **Bundled drive-by cleanup**: mixing unrelated formatting or refactors into the single approved repair scope.
