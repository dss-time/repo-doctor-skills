---
name: content-consistency-check
description: "Compare one or more artifacts for conflicting terminology, figures, dates, units, people, versions, links, and conclusions, reporting both locations, severity, conflict type, and a recommended authority. Use when reconciliation across content is primary; do not select a correct value without authoritative evidence or claim unsupported file-format checks. 中文触发：检查多个材料之间的事实与术语一致性"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Content Consistency Check

Read `references/productivity-evidence-and-file-safety.md` and `references/consistency-dimensions.md`.

1. Confirm the artifacts, comparison scope, authoritative sources if any, effective dates, and dimensions to compare.
2. Inventory actual format capabilities. Extract only what available tools can support from Markdown, text, documents, spreadsheets, PDFs, or presentations; report inaccessible files, sheets, slides, pages, formulas, or visuals.
3. Create a normalized comparison layer for terms, figures, dates, units, identities, versions, links, and conclusions while preserving each original value and location.
4. Classify each difference as a true conflict, formatting-only difference, unit conversion, rounding difference, time-basis difference, version/effective-date difference, or unknown.
5. Report both sides, context, impact, severity, confidence, and proposed authority. Do not silently choose the correct value; select one only when authoritative evidence establishes it.
6. Summarize systemic patterns and a reconciliation sequence. Keep the source artifacts read-only.

Requests primarily about structure, logic, grammar, and completeness within one document are outside this Skill’s scope.

# Output Contract

1. Scope, artifact inventory, and capability status
2. Conflict matrix with both locations and original values
3. Conflict type, severity, impact, and confidence
4. Recommended authority and evidence status
5. Systemic patterns, unresolved items, and reconciliation order
