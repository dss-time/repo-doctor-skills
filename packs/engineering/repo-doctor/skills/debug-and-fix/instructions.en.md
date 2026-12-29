# Debug and Fix

Load the [guarded workflow](../../references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, trace the symptom or first credible CI failure to a falsifiable root cause using logs, code and safe reproduction. A suspected cause does not authorize a fix. Identify a regression test that fails on the defect and passes after the fix. If existing coverage cannot catch the defect, agree the test path at the Scope Gate and add one focused regression test in the candidate.

Use the [workspace checklist](../../references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](../../references/language-security-boundaries.en.md). Reuse the authorization already given. Check matching `.repo-doctor/scars.json` invariants when present. A clean worktree and a confirmed low-risk local fix can use the regular scoped edit and direct regression check. When the worktree has uncommitted edits or material scope risks, capture a baseline before the first write (`npx repo-doctor-skills workflow isolate --host <codex|claude|cursor> --id <id> --scope <paths>` or `npx repo-doctor-skills change begin --id <id> --scope <paths>`) so Change Guard and Hooks enforce scope and verification. Conclude with the fix, observed check and any verification gap. Include a receipt when requested or emitted by Hooks.

## Anti-Patterns to Reject

- **Symptom swallowing**: adding `?.`, fallback defaults, or broad `catch` blocks at the crash site without fixing why upstream produced invalid state.
- **Tautological regression test**: asserting by recomputing the production formula or mocking out the broken seam so the test still passes if the fix is reverted.
- **Post-verify tweak**: editing any file after running the verification check without re-running verification (invalidates the tree-bound receipt).
