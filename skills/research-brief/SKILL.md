---
name: research-brief
description: "Define and answer a bounded research question with a source plan, evidence ledger, cross-checking, conclusions, unknowns, and next steps. Use when gathering or synthesizing evidence is the primary task; use report-writer when supplied material only needs a polished report, and never claim current research without accessible sources or network capability. 中文触发：定义并完成范围明确的研究简报"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: authorized-scope only | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Research Brief

Read `references/productivity-evidence-and-file-safety.md`. Use `assets/research-brief-template.md` when no format is supplied.

1. Define the research question, intended decision, audience, scope, exclusions, deadline, freshness requirement, and evidence standard.
2. Confirm whether supplied materials and network/search tools are actually accessible. If not, produce a source plan or limited brief and state that current research was not performed.
3. Prioritize primary, official, and directly authoritative sources; use reputable secondary sources for context and independent corroboration.
4. Record publisher, title, publication date, event date when different, locator, and access date. Keep short claims linked to their supporting sources.
5. Cross-check material claims, investigate conflicting dates or figures, and distinguish facts, source assertions, inferences, and recommendations.
6. Synthesize the answer, confidence, dissenting evidence, unknowns, limitations, and specific next research steps. Do not stretch conclusions beyond scope.

Hand polished long-form reporting from an already supplied evidence set to `report-writer`.

# Output Contract

1. Research question, scope, deadline, and evidence standard
2. Key conclusions with confidence
3. Evidence ledger with publication, event, and access dates
4. Conflicts and alternative interpretations
5. Unknowns, limitations, and next steps
