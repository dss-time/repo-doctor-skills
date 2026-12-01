# Debug and Fix

Load the [guarded workflow](../../references/guarded-workflow.en.md). Follow Scan, Scope Gate, Isolated Fix and Independent Verify in one run. Stop a dependent stage only for missing authorization, an unresolved risk or unusable evidence.

During Scan, trace the symptom or first credible CI failure to a falsifiable root cause using logs, code and safe reproduction. A suspected cause does not authorize a fix. Identify a regression test that fails on the defect and passes after the fix. If existing coverage cannot catch the defect, agree the test path at the Scope Gate and add one focused regression test in the candidate.

Use the [workspace checklist](../../references/user-workspace-safety.en.md) and inspect only matching sections of the [language safety index](../../references/language-security-boundaries.en.md). Reuse the authorization already given. A clean worktree and a confirmed low-risk local fix can use the regular scoped edit and direct regression check. Use the isolation and snapshot rules when user edits or material scope risks are present. Conclude with the fix, observed check and any verification gap. Include a receipt when requested or emitted by Hooks.
