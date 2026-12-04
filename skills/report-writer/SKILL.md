---
name: report-writer
description: "Draft or revise a structured report from user-provided goals, audience, evidence, and format, separating facts, quotations, inferences, recommendations, and unknowns. Use when the deliverable is a report; use research-brief when the main task is gathering and synthesizing evidence, and do not invent missing facts or claim DOCX/PDF generation without available tools and explicit authorization. 中文触发：撰写结构清晰、证据边界明确的报告"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Report Writer

Read `references/productivity-evidence-and-file-safety.md` before using sources or creating files. Use `assets/report-template.md` when the user has not supplied a structure.

1. Confirm the objective, audience, decision or use case, scope, tone, length, deadline, source set, and requested format. Ask only about choices that materially change the report.
2. Build an evidence ledger. Label facts, quotations, inferences, recommendations, and unknowns; preserve source locations, dates, units, and citation identifiers.
3. Select only useful sections, such as executive summary, background, method, findings, analysis, risks, recommendations, and appendices. Do not force every section into every report.
4. Draft conclusions proportionate to the evidence. Surface limitations and conflicting evidence instead of filling gaps.
5. Check terminology, figures, dates, units, cross-references, citations, and recommendation ownership for internal consistency.
6. Return Markdown by default. Generate DOCX or PDF only when the user requests it and the platform provides creation plus validation tools. Write to a new output path unless overwrite is explicit; report any unrendered or unverified checks.

Do not turn an open-ended evidence-gathering request into a completed research claim; hand that work to `research-brief`.

# Output Contract

1. Report objective, audience, scope, and format
2. Structured report with evidence-aware claims
3. Source and evidence notes
4. Limitations, unknowns, and conflicting material
5. Consistency checks and file-validation status
