---
name: pr-preparation
description: "Prepare a branch or diff for pull request submission by auditing branch hygiene, summarizing scope and Change Guard or verification receipt evidence, and drafting a structured PR description with risk and rollback notes. Use when packaging completed work into a PR without editing code, committing, pushing, or creating the PR; use safe-code-review for deep diff review, review-and-harden to fix findings, and release-readiness-check for release gating. 中文触发：汇总变更证据、自检分支卫生并生成结构化 PR 描述"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# PR Preparation

Prepare a branch or local diff for pull request submission without modifying files, staging, committing, pushing, or opening a remote PR.

Read [execution boundaries](references/execution-boundaries.en.md) when a permission or continuation decision needs details, and [workspace safety](references/user-workspace-safety.en.md) when inspecting dirty worktrees.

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

# Output Format

1. **Pre-PR Hygiene Status**: `READY` or `NEEDS ATTENTION` with concrete file/line findings (scope drift, debug leftovers, secret risks, missing companion updates).
2. **PR Title & Description** (ready to paste):
   - Summary (why and what changed)
   - Scope & key files
   - Verification evidence (actual commands/results or Change Guard receipt summary; mark unrun checks `unverified`)
   - Risk & rollback notes
3. **Open Items / Unverified Scope**: List only genuine gaps; omit empty sections.
