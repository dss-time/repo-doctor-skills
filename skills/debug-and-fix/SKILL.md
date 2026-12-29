---
name: debug-and-fix
description: "Use when a concrete runtime error or CI failure needs diagnosis, repair, and a regression check in the same request. Do NOT use when the user only reports an error without asking to fix it, or already specifies the exact edit. 中文触发：诊断具体故障并完成范围受限的隔离修复；跑不起来，帮我修一下；点保存就报错，帮我修好；CI 挂了，修好再跑一遍"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Debug and Fix

Load the [guarded workflow](references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, trace the symptom or first credible CI failure to a falsifiable root cause using logs, code and safe reproduction. A suspected cause does not authorize a fix. Identify a regression test that fails on the defect and passes after the fix. If existing coverage cannot catch the defect, agree the test path at the Scope Gate and add one focused regression test in the candidate.

Use the [workspace checklist](references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](references/language-security-boundaries.en.md). Reuse the authorization already given. Check matching `.repo-doctor/scars.json` invariants when present. A clean worktree and a confirmed low-risk local fix can use the regular scoped edit and direct regression check. When the worktree has uncommitted edits or material scope risks, capture a baseline before the first write (`npx repo-doctor-skills workflow isolate --host <codex|claude|cursor> --id <id> --scope <paths>` or `npx repo-doctor-skills change begin --id <id> --scope <paths>`) so Change Guard and Hooks enforce scope and verification. Conclude with the fix, observed check and any verification gap. Include a receipt when requested or emitted by Hooks.

## Anti-Patterns to Reject

- **Symptom swallowing**: adding `?.`, fallback defaults, or broad `catch` blocks at the crash site without fixing why upstream produced invalid state.
- **Tautological regression test**: asserting by recomputing the production formula or mocking out the broken seam so the test still passes if the fix is reverted.
- **Post-verify tweak**: editing any file after running the verification check without re-running verification (invalidates the tree-bound receipt).

## Output Contract

In `fast` and `standard` modes, write for the user in plain language without internal workflow jargon (omit terms like Scope Gate, Change Guard, or PR receipt unless requested or emitted by Hooks):

1. Confirmed cause and what changed (files and behavior).
2. Actual check run and observed result.
3. Remaining gaps or risks (omit if none).

Include the isolated worktree or patch location when used. In `audit` mode (or when requested / emitted by Hooks), also include the verification receipt path and Change Guard summary.
