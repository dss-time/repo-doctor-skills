---
name: presentation-outline
description: "Design an audience-specific presentation story and slide-by-slide outline with each slide's purpose, title, key points, evidence, and suggested visual. Use when the default deliverable is an outline; generate PPTX only when the user explicitly requests it and capable presentation tools are available, and do not invent missing data or turn a report into dense slides. 中文触发：为目标受众设计可执行的演示提纲"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Presentation Outline

Read `references/productivity-evidence-and-file-safety.md`. Use `assets/presentation-outline-template.md` when no format is supplied.

1. Confirm the audience, objective, venue, duration, delivery mode, expected decision, core conclusion, source material, and whether only an outline or an actual deck is authorized.
2. Build a story arc appropriate to the objective: context, tension or question, evidence, options, recommendation or takeaway, and next step. Do not copy report sections mechanically.
3. Allocate time and slides. Give each slide one primary purpose, a message-led title, limited supporting points, required evidence, and one useful visual suggestion.
4. Mark missing figures, sources, approvals, or graphics as explicit placeholders with acceptance criteria. Do not fabricate data or citations.
5. Check narrative continuity, evidence coverage, repetition, density, terminology, numerical consistency, and whether the conclusion answers the opening question.
6. Return the outline by default. Create PPTX only under explicit authorization and with a capable presentation tool; save to a new path, render-check the deck when possible, and report unverified layout checks.

# Output Contract

1. Audience, objective, duration, and core conclusion
2. Story arc and timing
3. Slide-by-slide purpose, title, points, evidence, and visual
4. Data/source placeholders and approvals needed
5. File and render-validation status when PPTX is authorized
