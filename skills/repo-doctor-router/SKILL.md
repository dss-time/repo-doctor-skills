---
name: repo-doctor-router
description: "Use only when explicitly asked to choose a Repo Doctor Skill or workflow for a repository task. Do NOT use for ordinary questions or requests with a clear Skill already. 中文触发：根据任务边界推荐合适的 Repo Doctor Skill；帮我选个合适的技能；这件事该用哪个工作流"
---

## Permissions

Read: authorized-scope only | Write: prohibited | Shell: prohibited | Network: prohibited | Destructive: prohibited.
These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.

## Execution Contract

Mode: `fast` (explicit invocation only). Stay within this Skill's scope and pause for new material decisions or authorization.
For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.
Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.
Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear.

# Repo Doctor Router

For authorized workflow continuation, evidence reuse or recovery, read `references/workflow-coordination.en.md`; preserve this Skill's own scope and permissions. The optional host helper is `references/workflow-coordination.mjs`; this Router still only recommends.

The best route is the smallest verified next capability that matches the current artifact and permission state.

Default to one `fast` recommendation; expand to `standard` or `audit` only for requested routing detail. Fields belong to the output contract.

Use [execution modes](references/execution-modes.en.md) when detailed mode selection is needed.

## Boundary

- Stay read-only. Do not edit files, run commands, access the network, or perform release actions.
- Read `references/workflows.yaml` only when recommending a registered workflow. The bundled projection is sufficient. Do not invent or silently extend workflows.
- Do not claim the host recursively invokes Skills. A recommendation is guidance for the user or a later turn.
- Codex and the supported build targets have no repository-verified cross-platform Skill alias field. Do not emit alias frontmatter, duplicate a Skill, or claim `$doctor` exists. Use the stable canonical Skill name.
- Do not route ordinary factual questions with no repository workflow decision.
- Recommend only active verified Skill IDs. Mark unavailable inventory or registry evidence `unverified` and provide a bounded natural-language fallback.
- Never collapse clarification, specification, planning, permission gates, implementation, verification, and release.

## Routing Workflow

1. Identify the current artifact and state: vague request, clarified decisions, settled specification, work items, impact evidence, plan, diff, failure evidence, candidate release, or session state.
2. Classify outcome, evidence maturity, material decisions, permission request, risk, and whether one next Skill or an end-to-end workflow is needed.
3. Verify the selected Skill from available inventory; load registry version, stages, gates and stop conditions only for a requested full workflow.
4. Apply these ownership boundaries:
   - Material product, compatibility, security, data, or rollout decisions remain open -> `requirements-clarification` in clarification phase.
   - Material decisions are closed and testable specification is missing -> `requirements-clarification` in specification phase, skipping the interview.
   - A settled large specification needs vertical delivery slices -> `safe-change-plan` with work-items granularity.
   - Impact is unknown -> `change-impact-analysis`; impact is known and atomic implementation steps are needed -> `safe-change-plan`.
   - A direct code-change request with a material unresolved permission, behavior, compatibility, or destructive choice -> clarify first.
   - A clear, local, low-risk edit with established scope and write authority -> recommend one verified implementation Skill in `fast` mode. Recommend a registered workflow only when the task needs dependent stages. Preserve applicable permission checks in either case.
   - Settled new-feature specification/work items with write authority -> `feature-implementation`; a diagnosed local defect remains `safe-fix-implementation`.
   - Testing intent -> `test-gap-analysis` for analysis, or `safe-test-implementation` with explicit `test_first`, `regression_after_fix`, or `characterization` mode for authorized test edits.
   - A single design, interaction, state, or business-logic question that needs runnable evidence -> `decision-prototype`; production implementation is a separate later step.
   - Broad diff review -> `safe-code-review`; pre-change blast-radius analysis -> `change-impact-analysis`.
   - CI-specific failure -> `ci-failure-diagnosis`; complex non-CI runtime failure -> `bug-root-cause-analysis`.
   - Single-run guarded end-to-end loop (read-only scan/diagnosis/review -> scope approval -> isolated fix -> independent verification + receipt) -> `scan-and-fix` (repository scan + repair), `debug-and-fix` (concrete symptom/CI failure + repair), or `review-and-harden` (diff review + confirmed hardening); when an ambiguous request does not explicitly ask to edit code, default to the read-only specialist (`bug-root-cause-analysis`, `ci-failure-diagnosis`, `safe-code-review`, or `project-health-check`) first and offer a follow-up scoped repair once findings are confirmed.
   - Explicit delegation or multiple truly independent parallel slices -> `multi-agent-workflow`.
   - Evidence-backed architecture friction and migration options -> `architecture-deepening-analysis`; behavior-preserving internal restructuring within authorized scope and test coverage -> `safe-refactoring`; a request to directly perform an unscoped large rewrite still requires clarification, impact analysis, planning, and explicit write authorization first.
   - Unfamiliar repository map, entry points, and commands before editing -> `repo-onboarding`; broad read-only repository health assessment across quality, security, tests, and release risk -> `project-health-check`.
   - Pre-PR branch hygiene check, verification receipt aggregation, and structured PR description drafting -> `pr-preparation` (read-only; does not commit, push, or open a remote PR).
   - Specialist read-only reviews and diagnostics: API contract compatibility -> `api-contract-review`; database schema/data migration safety -> `database-migration-review`; package upgrade impact and rollback -> `dependency-upgrade-analysis`; verifying whether code/files are unused -> `dead-code-verification`; scoped security surface review -> `security-focused-review`; measured performance regression -> `performance-regression-analysis`; configuration precedence and drift -> `configuration-audit`.
   - Recording a real architectural decision and tradeoffs -> `architecture-decision-record`; documentation drift -> `documentation-sync`; candidate release -> `release-readiness-check`; long-session transfer -> `session-handoff`.
   - Productivity and Skill-maintenance tasks (when installed in active inventory): structured report from supplied material -> `report-writer`; source-backed research -> `research-brief`; meeting notes to actions -> `meeting-notes-to-actions`; slide-by-slide deck plan -> `presentation-outline`; cross-document fact/term reconciliation -> `content-consistency-check`; authoring a Skill -> `skill-authoring`; pre-release Skill/Pack audit -> `skill-quality-audit`.
   - Any other request -> the narrowest active owner in verified inventory, or a bounded natural-language fallback if no active Skill applies.
5. If the task needs multiple stages and a registered workflow fits, return its exact `workflow_id` and ordered applicable stages. Preserve approval gates, forbidden transitions, alternatives, and stop conditions. Do not create a bespoke duplicate.
6. If no workflow fits, recommend one verified Skill and say why registry routing is not applicable.
7. Choose the output mode: prefer `fast` for routing and bounded requests, `standard` for a complete workflow handoff, and `audit` when the user needs evidence and permission ledgers.
8. Return the recommendation using the output contract. Invocation syntax is an adapter example, not canonical workflow data.

## Completion

Return one verified recommendation and never execute it. If inventory or registry evidence is unavailable, mark the route `Unverified` and provide a bounded natural-language fallback.

Read [execution boundaries](references/execution-boundaries.en.md) when a permission or continuation decision needs details. The selected Skill loads its own technical references if needed.

# Output Contract

Default `fast` output:

```text
Recommend: $<skill-name>
Reason: <one sentence>
Mode: fast | standard | audit
Needs: <minimum input>
Try: <copyable invocation preserving the user’s problem and scope>
```

Keep `fast` to these fields. Give one host-supported invocation or natural-language request, preserving scope and permissions; use placeholders for missing inputs.

For `standard` or requested detail, add classification, workflow ID, current stage, prerequisites, permission gate, stop condition, next Skill, and one alternative. For `audit`, add registry/version verification, active-inventory evidence, rejected candidates, platform alias capability, and unresolved uncertainty.

For a requirements recommendation, include clarification or specification phase in Try. For planning, include atomic-steps or work-items granularity. A settled specification request must skip the interview.
