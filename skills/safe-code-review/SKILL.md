---
name: safe-code-review
description: "Use when a concrete diff or pull request needs review for correctness, intent, and risk, including when the user does not ask to edit code. Do NOT use for drafting a PR description or when the user asks to fix findings. 中文触发：审查代码改动并按优先级报告可操作问题；看下 PR；帮我看看这次改得有没有问题；审一下这个 diff"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Safe Code Review

Independent review axes prevent a clean result in one concern from hiding a failure in another.

Default output is `fast`; use `standard` or `audit` for detailed evidence, following the output contract.

## Boundary and Evidence

- Read repository instructions, the original request, relevant specification and acceptance criteria, diff, surrounding code, interfaces, and tests before judging.
- Do not modify files or implement fixes. Do not invent behavior, requirements, or passing validation.
- Prioritize correctness and material risk over style. Search references before recommending deletion and require compatibility evidence before public-interface changes.
- Use P0/P1/P2/P3. Every finding requires file, tight location, evidence, severity, impact, recommendation, and validation method.
- Do not create findings to fill a list. Record findings and evidence gaps per axis; show the breakdown in detailed output rather than guessing.

## Axis A: Repository Conformance

Evaluate only compliance with repository instructions, documented architecture constraints, naming, test conventions, relevant ADRs, and language/framework conventions. Distinguish documented violations from judgment calls. Do not use the requested feature as evidence on this axis.

## Axis B: Change Intent Fidelity

Evaluate only whether the change implements the original request, specification, and acceptance criteria. Check missing behavior, partial criteria, scope drift, unauthorized behavior, and implementation that looks reasonable but solves a different problem. If intent evidence is unavailable, mark this axis `insufficient evidence`; do not infer the requirement from the code.

## Axis C: Operational Safety

Evaluate only operational consequences: data migration and integrity, compatibility, authorization and security, rollback capability, runtime behavior, resource use, observability, release sequencing, and release blockers. Do not turn style or unmet product scope into an operational finding unless it independently creates runtime risk.

## Synthesis

1. Pin the reviewed diff or file set and record the evidence sources available to each axis.
2. Run all three axes separately, even without subagents. Do not pass conclusions, assumptions, or severity rankings from one axis into another.
3. Complete each axis independently, then report at the requested output depth.
4. Aggregate only after all axes finish. Merge duplicates by root problem while retaining every contributing axis and the strongest direct evidence.
5. Rank by user impact and likelihood. Do not inflate severity because multiple axes observed the same root problem.
6. Report commands/tests actually run, skipped validation, residual risks, and a bounded next action. Review-only authority never permits a fix.

## High-Signal Anti-Patterns & Follow-Up Transition

- **Co-mutated mock illusion**: the diff changes a return shape or error contract and updates mocks in unit tests to match, hiding breakage in real consumers.
- **Silent partial-update loss**: an update path overwrites or drops omitted or falsy (`0`, `false`, `""`) fields that existing callers expect to preserve.
- **Sibling guard omission**: a new endpoint or mutation path skips the permission, tenant-ownership, or validation check enforced on neighboring handlers.
- **Authorized follow-up transition**: keep the review response strictly read-only. If the user replies in a follow-up turn explicitly authorizing fixes for confirmed findings, lock the approved file scope, protect preexisting edits, and apply `review-and-harden` / `safe-fix-implementation` verification safeguards directly in the current session.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

Before editing user files or running test/build/diagnostic commands, read [user workspace safety](references/user-workspace-safety.en.md) and apply relevant sections. Read-only analysis/review uses it when assessing authorization/business invariants, existing-data update semantics, validation isolation or edit conflicts; preserve this Skill's own permissions.

For applicable changes, Axis B checks preserved authorization/business behavior against original intent. Axis C checks omission/clear/replacement and concurrency semantics, actual test/build isolation, and whether edits/rollback overwrite preexisting or later user work. Evaluate evidence and the actual diff; missing relevant evidence remains unknown.

# Output Contract

Default `fast`: write in plain language — conclusion, scope, and evidence-backed P0/P1/P2 findings. Each finding includes severity, file/location, problem and impact, decisive evidence, and an actionable recommendation without duplicate fields.
State no findings briefly; add material evidence gaps only when present. Omit empty risks, blockers, and forced next steps. When confirmed P0/P1/P2 findings exist and the user has not asked to edit code yet, end with one short offer to fix the confirmed issues in scope.
`standard` adds the three axis results, validation advice and useful P3 findings.
`audit` adds sources, commands, skipped checks and permissions.
Complete all three checks; never invent findings or implement fixes.
