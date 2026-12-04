---
name: repo-onboarding
description: "Use when someone new to a repository needs its entry points, module map and test commands before editing. Do NOT use for a quick project summary or a question about one function. 中文触发：快速梳理陌生仓库结构、入口和真实命令；刚接手这个仓库，从哪儿看起；想改这个项目，入口和测试在哪"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (bounded implicit invocation allowed). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Repo Onboarding

Use this skill to understand an unfamiliar repository before editing code.

## Safety Boundary

- Read-only by default.
- Do not modify files.
- Do not run Shell commands. Read repository files through native read-only file APIs. If those APIs are unavailable, report the missing evidence and the minimum input needed.
- Separate facts from assumptions.

## Workflow

1. Inspect repository metadata and top-level structure.
2. Identify the language, framework, package manager, and build tools.
3. Read the relevant README, manifest, config, CI, test, and plugin files; reuse current evidence and follow only links needed to establish the map, rather than exhaustively reading every directory.
4. Identify entry points, core modules, scripts, and validation commands.
5. Identify risky areas such as public interfaces, shared utilities, authentication, data migrations, generated files, release scripts, or build config.
6. Produce the practical onboarding map using the output contract.

Read [execution boundaries](references/execution-boundaries.en.md). For code analysis, implementation or verification whose rules depend on the stack, consult [language and runtime selection](references/language-security-boundaries.en.md) and apply only relevant component profiles. Routing, handoff and ordinary documentation work do not require language profiles.

# Output Format

Default `fast` map:

1. Project summary and stack with evidence.
2. Entry points, core flow, relevant directories/files and reading order.
3. Run/validation commands with sources; separate documented commands, executed results and unknowns. State once if nothing ran; a script definition is not a passed check.
4. Risks, material unknowns and one next step.

Omit exhaustive inventories and empty sections. Without repository evidence, give the limitation and minimum needed input, not a guessed map. Requested detail or `standard`/`audit` expands directory/module roles, flow, reading order and validation evidence within scope; permissions stay unchanged.
