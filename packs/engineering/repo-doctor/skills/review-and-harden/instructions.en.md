# Review and Harden

Load the [guarded workflow](../../references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, review the requested diff and relevant trust boundaries read-only. Prioritize confirmed findings tied to changed lines and caller behavior. Load the language profile only for the touched components.

Use the [workspace checklist](../../references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](../../references/language-security-boundaries.en.md). Use the locked scope for the isolated fix. Run the independent verification stage and produce a PR receipt from observed results. Keep worktree paths, changed files and any remaining limitations explicit.
