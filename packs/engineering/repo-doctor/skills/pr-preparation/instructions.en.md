# PR Preparation

Prepare a branch or local diff for pull request submission without modifying files, staging, committing, pushing, or opening a remote PR.

Read [execution boundaries](../../references/execution-boundaries.en.md) when a permission or continuation decision needs details, and [workspace safety](../../references/user-workspace-safety.en.md) when inspecting dirty worktrees.

## Workflow

1. **Inspect branch and diff read-only**: Check `git status`, branch diff against the target base, and commit history. Record exact changed files, untracked files, and whether unrelated dirty edits exist.
2. **Audit pre-PR hygiene**: Scan the diff for blocking hygiene issues:
   - Unrelated edits outside the intended PR scope
   - Debug leftovers, temporary files, or unresolved placeholders (`TODO`/`FIXME`/`TBD` introduced by the diff)
   - Credential-like values, private paths, or accidental secrets
   - Missing companion updates (tests, docs, migrations, or generated artifacts) clearly implied by the changed files
3. **Collect observed verification evidence**: Gather actual verification results from local Change Guard status, Stop Hook PR receipts under `.repo-doctor/hooks/`, or observed test/lint commands. Never fabricate passing checks or infer green CI; mark unrun checks `unverified`.
4. **Assess risk and rollback**: Summarize blast radius, breaking or behavioral changes, deployment/migration order if applicable, and concrete rollback steps.
5. **Draft the PR package**: Emit a ready-to-paste PR title and description grounded strictly in observed files and evidence, followed by any blocking pre-PR checklist items that must be resolved before pushing.

## Completion and Stop Conditions

- Complete when the hygiene audit, observed verification summary, risk/rollback notes, and ready-to-paste PR description are returned with zero file writes and zero Git/remote mutations.
- Stop and mark blocked items explicitly if secrets, unrelated dirty edits, or unverified critical changes are present; never hide gaps to make the PR look ready.
