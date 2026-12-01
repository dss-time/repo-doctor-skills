---
name: project-health-check
description: "Explicit-invocation broad repository diagnosis across architecture, correctness, security, performance, dependencies, tests, and general release risk. Do not trigger for a bounded file, error, diff, or simple request. Use a specialized review for one dependency upgrade, API contract, migration, dead-code candidate, security surface, performance regression, configuration scope, or release candidate. Use when a user requests a read-only, repository-wide health assessment. Do NOT use when the user requests a repair or a specific bug diagnosis. 中文触发：评估项目的架构、质量、安全、测试和发布风险"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `standard` (explicit invocation only). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Project Health Check

Use this skill for a broad repository diagnosis. Do not start by rewriting code.

## Review Dimensions

- Architecture risk
- Type risk
- Test gaps
- Security risk
- Performance risk
- Dependency risk
- Maintainability issues
- Dead or redundant code
- Release risk

## Workflow

1. Inspect metadata, scripts, test config, CI, and source layout.
2. Identify core modules and shared utilities.
3. Search references before calling code unused.
4. Check test coverage signals and release commands when available.
5. Prioritize by real user or release risk.
6. Assess every review dimension; report findings and evidence using the output contract, marking any unassessed dimension.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

# Output Format

Default to three compact parts:

1. Health conclusion, inspected scope, unassessed dimensions and missing evidence.
2. P0/P1/P2/P3 findings with location/evidence, user or release impact and next action. Merge duplicate causes; omit empty sections.
3. Test gaps, release uncertainty, proposed validation and one priority next step. Distinguish inspected configuration from executed checks.

Do not repeat conclusions or imply unchecked coverage. If no supported issue is found, limit that conclusion to the inspected scope. On request, expand dimension evidence and a phased roadmap. Requested health tables use evidence-backed qualitative states, including unknowns, not invented scores.
