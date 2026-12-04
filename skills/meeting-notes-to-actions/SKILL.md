---
name: meeting-notes-to-actions
description: "Convert supplied meeting notes or transcripts into a summary, decisions, action items, owners, due dates, dependencies, and open questions while distinguishing discussion, proposals, decisions, and commitments. Use when the source is meeting material; do not invent owners, dates, decisions, or task-system updates, and mark missing fields TBD. 中文触发：把会议记录整理为可执行的行动项"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Meeting Notes to Actions

Read `references/productivity-evidence-and-file-safety.md`. Use `assets/action-items-template.md` for a task-system-ready table.

1. Confirm the meeting date only if present, participants only if present, and whether the output should be concise or retain discussion context.
2. Read the complete notes before extraction. Separate factual updates, discussion, proposals, explicit decisions, explicit commitments, blockers, and open questions.
3. Create an action only when the notes contain an actionable commitment or the user asks to convert a clearly stated recommendation. Preserve the supporting context or source excerpt.
4. Copy explicit owners and due dates exactly. Use `TBD` when absent or ambiguous; never infer ownership from who spoke or infer dates from urgency words.
5. Merge duplicates only when action, scope, and outcome match. Preserve distinct dependencies, acceptance conditions, and conflicting statements.
6. Return a summary, decisions, action table, dependencies, risks, and questions requiring confirmation. Do not claim tasks were created in an external system unless a tool actually completed that action under user authorization.

# Output Contract

1. Meeting summary
2. Explicit decisions
3. Action table with owner, due date, dependency, and evidence
4. Open questions and TBD fields
5. Risks, blockers, and external-system status
