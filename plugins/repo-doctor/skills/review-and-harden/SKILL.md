---
name: review-and-harden
description: "Use when asked to review a concrete diff or security boundary and fix confirmed findings in the same run. Do NOT use for a read-only PR review, a review without a fix request, or drafting a PR description. 中文触发：审查差异、修复确认问题并生成验证证明；看下 PR，有问题就修；审下这次改动，把确认的问题改掉"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Review and Harden

**Before editing:** Inspect Git status and the target diff. Skip Change Guard for read-only tasks and clean, low-risk edits. Require a scoped baseline for overlapping user edits, public API or contract changes, protected paths, explicit preservation of existing edits within a restricted task, or other material scope risks. File count alone is insufficient.

With shell and local diagnostic writes permitted, reuse a valid baseline for this task, worktree and scope or run `node "<this Skill's absolute directory>/references/change-guard-entry.mjs" begin --root "<worktree>" --id <task-id> --scope <authorized-path> --json` before the first write, including tests. Repeat --scope per path. This bundled entry works offline without a global CLI. Confirm baseline_created for a new baseline or baseline_available via status for reuse. Apply command preflight before tests or builds. For a scoped Guard, run the approved test once via this entry with `verify --root "<worktree>" --id <task-id> --json -- <executable> [args...]` or workflow verify. After the final write and any verification, run the same entry with `check --root "<worktree>" --id <task-id> --json`. Inspect findings. Only a current passed verification counts. Follow [workspace safety](references/user-workspace-safety.en.md) §4 for reuse and fallback. Git diff alone cannot establish Guard coverage.

Load the [guarded workflow](references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, review the requested diff and relevant trust boundaries read-only. Prioritize confirmed findings tied to changed lines and caller behavior. Load the language profile only for the touched components.

Use the [workspace checklist](references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](references/language-security-boundaries.en.md). Check matching `.repo-doctor/scars.json` invariants when present. Use the locked scope for the isolated fix. Run the independent verification stage and produce a PR receipt from observed results. Keep worktree paths, changed files and any remaining limitations explicit.

## Anti-Patterns to Reject

- **Co-mutated mock illusion**: trusting passing tests when the diff changed both a contract and its test mock while real callers remain broken.
- **Speculative hardening**: rewriting unconfirmed P3 style items or expanding edits outside the approved findings.
- **Post-verify edit**: tweaking code or comments after verification ran without re-running the verification command.

## Output Contract

In `fast` and `standard` modes, write in plain language without internal workflow jargon (save Change Guard and receipt details for `audit` mode or when requested / emitted by Hooks):

1. Confirmed findings by severity and what was fixed (files and behavior).
2. Actual verification command and observed result.
3. Remaining risks, blocked items, or unverified scope (omit if none).

Include the isolated worktree or patch location when used. In `audit` mode (or when requested / emitted by Hooks), also report authorized paths, Change Guard findings, and the PR receipt path.
