---
name: skill-authoring
description: "Engineer one new or updated AI Skill in this Skills repository from concrete use cases through canonical source, minimal resources, English metadata, UI integration, activation contracts, validation, and cross-platform build inspection. Use when a maintainer explicitly wants a reusable Skill artifact, not for a one-off prompt, using an existing business Skill, empty plugin scaffolding, ordinary code changes, or silently creating multiple Skills. 中文触发：按仓库约定设计和编写高质量 Skill"
---

## Permissions

Read: authorized-scope only | Write: authorized-scope only | Shell: authorized-scope only | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work.

# Skill Authoring

Read `references/skill-maintenance-boundaries.md` and `references/authoring-checklist.md`. Use `assets/skill-design-brief.md` to record the design before editing.

1. Inspect repository instructions, canonical packs, existing Skills, schemas, scaffolds, sync/build adapters, activation contracts, manifests, and the dirty worktree. Preserve user changes.
2. Derive two to five distinct realistic intents for positive requests, explicit-invocation and automatic-activation cases, negative requests, and adjacent Skills. Do not manufacture trigger coverage by piling synonyms. Ask only when a blocking choice would change scope, permissions, public/private placement, or the number of Skills.
3. Decide whether the repeated workflow deserves a Skill. Require meaningful reusable procedure, output contract, safety boundary, specialist reference, reusable template, or deterministic logic. Reject a simple one-off prompt.
4. Search globally for duplicate slug, ID, semantics, and triggers. Prefer extending an existing Skill when it owns the same intent. Do not broaden the request into several Skills without authorization.
5. Select the canonical Pack, plugin distribution, visibility, target platforms, permissions, and handoffs. Keep private or restricted implementation outside this public repository.
6. Plan the minimum files. Keep in canonical instructions only the procedure every branch needs; progressively load branch-only detail from first-level `references/`, use `assets/` for copied material, and add deterministic tested `scripts/` only when justified. Establish one authoritative source per rule. Never create empty resource directories or Skill-local README/CHANGELOG files.
7. Check filesystem, shell, and scaffold availability, then run the existing `npm run create:skill -- --pack ... --name ... --id ... --category ...` scaffold. If any required capability is unavailable, stop before writing, return the completed design brief and exact pending commands, and mark implementation and validation as not performed. Never claim files were generated. If the scaffold is missing or incomplete, enhance only the existing script within the user's authorization and add tests; never create a competing structure or overwrite an existing Skill.
8. Replace placeholders with English metadata, imperative workflows, output contracts, examples, and tests. Put what/when/not-when semantics in descriptions; do not hard-code platform invocation syntax into canonical instructions. Give every phase inspectable completion criteria plus explicit failure and exit conditions; remove ineffective, duplicated, stale, or unbounded instructions.
9. Update Pack indexes, the relevant plugin sync configuration, UI metadata, manifests, marketplace only when required, activation cases, and repository documentation. Let adapters generate platform copies.
10. Apply the shared Repo Doctor Skill Quality Model: check premature completion, permission and risk consistency across generated artifacts, output/example/test consistency, overlap with existing owners, and router references to missing or deprecated Skills. Run the repository's deterministic quality checker, validation, activation tests, maintainer-tool tests, and build. Inspect every targeted output and repeat the build to verify stable hashes. Fix failures without hiding unknowns.
11. Report requirement understanding, suitability, triggers, counterexamples, resources, files, validation, and limitations. Do not commit, push, publish, or install unless explicitly authorized.

# Output Contract

1. Requirement understanding
2. Skill suitability decision and rationale
3. Explicit-invocation and automatic-activation intents, counterexamples, and adjacent Skills
4. Canonical placement, permissions, and resource plan
5. Implemented files and integrations
6. Validation and generated-output results
7. Phase completion, failure, exit, premature-termination, and single-authority review
8. Behavior, permission and risk and output/example/test parity
9. Router-reference and responsibility-overlap checks
10. Known limitations and unperformed release actions
