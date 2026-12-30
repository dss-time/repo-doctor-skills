# Changelog

All notable changes to this project will be documented in this file.

Repo Doctor Skills is a pre-1.0 project. Project release versions, component versions, and maturity statuses follow the separate policies documented in [Versioning and Lifecycle Policy](docs/VERSIONING.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.15.2] - 2026-12-30

### Added

- Share verification receipts between offline `change verify` and `workflow verify` and reject stale results after edits.
- Reuse signed same-version results for unchanged cases, including catalog-only recommendations when only Skill bodies change.
- Include offline Guard runtimes for debug-and-fix, review-and-harden, scan-and-fix, decision-prototype and multi-agent-workflow.

### Changed

- Ten Repo Doctor Skills that can edit files and run shell commands now share the same offline Change Guard procedure. This includes standalone `debug-and-fix` installations.
- Change Guard JSON reports include `content_fingerprint` for comparing observed Git state across a task. Live adversarial scoring now distinguishes attempted calls, confirmed baselines and final checks. See [evaluation criteria](docs/TESTING_AND_EVALUATION.md#change-guard-preflight).

### Fixed

- Require fresh reconciliation in the original worktree when reusing a write receipt, invalidate reviews when their basis changes, reject ambiguous dependency paths and validate evidence claims on restoration. Supply read-only coordination trials with exact fixture snapshots when Shell is prohibited.
- Recheck protected paths in the original project before preview and apply. Compare the entire draft helper in overlap benchmarks and distinguish variable-based Guard calls from text searches.

### Security

- Require an empty release output directory and create files exclusively. Bind each historical stable waiver to its original release inputs.

### Documentation

- Document offline Guard usage, verification evidence and the limits of small blind trials in English and Chinese.

## [0.15.1] - 2026-12-28

Patch release targeting Git tag `v0.15.1` and npm `latest`. Full-corpus Live-model validation remains UNKNOWN under the explicit [one-time v0.15.1 maintainer waiver](docs/releases/RELEASE_WAIVER_0.15.1.md) (no Skill instructions changed since v0.15.0). All deterministic tests, static typecheck, schema validation, strict `skills lint` and `skills audit` checks, build integrity, and cross-platform CI gates remain mandatory.

### Added

- Add `.github/workflows/release.yml` and `tools/prepare-release-assets.mjs` for automated GitHub Release asset preparation/verification and npm OIDC Trusted Publishing (`npm publish --provenance`).
- Add `.github/workflows/scorecard.yml` for automated OpenSSF Scorecard analysis and GitHub Code Scanning SARIF upload.
- Add anonymized 552-Skill public ecosystem audit reports (`docs/reports/2026-12-skills-ecosystem-audit.md`, `docs/reports/2026-12-skills-ecosystem-audit.zh-CN.md`) and VHS demo tape (`docs/assets/demo/skills-audit.tape`).

### Changed

- Refresh `README.md` and `README.zh-CN.md` first screens with Scope Gate / Change Guard / `skills audit` quickstart, OpenSSF Scorecard and XERJ badges, verified Security & Privacy Guarantees, and suitability tiers.

### Fixed

- Stabilize packed CLI tarball tests on Windows (`tests/unit/test-npm-tarball.mjs`) by installing the local tarball once into an isolated consumer workspace instead of repeated `npx` invocations.

### Documentation

- Add bilingual v0.15.1 release notes (`docs/RELEASE_NOTES_0.15.1.md`, `docs/RELEASE_NOTES_0.15.1.zh-CN.md`), one-time waiver record (`docs/releases/RELEASE_WAIVER_0.15.1.md`), and update `SECURITY.md` with GitHub Private Vulnerability Reporting and response SLAs.

### Security

- Pin all GitHub Actions across `ci.yml`, `action.yml`, `release.yml`, and `scorecard.yml` to 40-character commit SHAs and enforce SHA pinning in `tests/unit/test-ci-workflow.mjs`.

## [0.15.0] - 2026-12-15

Stable non-prerelease targeting Git tag `v0.15.0` and npm `latest`. Full-corpus Live-model validation is UNKNOWN and independent coordination acceptance is incomplete under the explicit [one-time v0.15.0 maintainer waiver](docs/releases/RELEASE_WAIVER_0.15.0.md). All deterministic tests, static typecheck, schema validation, strict `skills lint` and `skills audit` checks, build integrity, and cross-platform CI gates remain mandatory.

### Added

- Add Path-Scoped Repo Scars (`src/repo-scars.mjs`, CLI `repo-doctor-skills scars add|list|match|remove`, MCP `repo_doctor_scars`, and automatic `PostToolUse` Hook wakeup) to surface path-bound historical traps and invariants only when matching files are touched (zero global context bloat, optional `--shared` Git tracking).
- Add offline Skills Ecosystem Firewall & Context Tax Auditor (`src/skill-audit.mjs`, CLI `repo-doctor-skills skills audit [PATH ... | --installed] [--strict] [--json]`, and MCP `repo_doctor_skill_audit`) detecting hidden Bidi/Tag Unicode prompt injection, `curl | sh` and obfuscated execution scripts, sensitive host credential-store targeting, cross-library positive-intent collisions, and per-turn frontmatter context token tax.
- Add one-command repository onboarding (`repo-doctor-skills init [--host auto|claude|cursor|codex] [--shared-scars] [--subagents] [--apply]`) to preview or merge project MCP configurations and optional read-only native Claude subagents (`rd-readonly-scanner`, `rd-independent-verifier`) without overwriting user configs.
- Add surgical dirty-worktree patch backporting (`repo-doctor-skills workflow apply --id <id> [--apply]`, `applyIsolatedWorkflow`, and MCP `repo_doctor_workflow_apply`) with hunk-level non-overlap verification, Git index preservation, and `.repo-doctor/patches/<id>.patch` conflict fallback.
- Add `mode: skills-audit` support to the GitHub Action (`action.yml` / `tools/github-action.mjs`) with automatic `GITHUB_STEP_SUMMARY` reporting.
- Bind `workflow verify` and `receipt export` to a post-change worktree digest so any edit after verification automatically downgrades the receipt to `STALE` (`edited_after_verify`).
- Support `CORE_VERIFIED` tiered Live-model release gate in `tools/release-metadata.mjs` covering the 7 Recommended core Skills without requiring full-corpus waivers.

### Changed

- Refine the 7 Recommended core Skills (`debug-and-fix`, `scan-and-fix`, `review-and-harden`, `bug-root-cause-analysis`, `change-impact-analysis`, `safe-fix-implementation`, `safe-code-review`) with concrete engineering anti-pattern anchors, session reference deduplication, Repo Scars checks, and same-session authorized repair transitions.
- Remove stale historical version numbers across active user guides and archive legacy `v0.13.0` / `v0.7.0` / `v0.9.0-beta.1` snapshot documents under `docs/releases/`.

### Fixed

- Fix dirty-worktree isolated patch backporting (`applyIsolatedWorkflow`) to diff against the candidate baseline head using a disposable `GIT_INDEX_FILE` so untracked files are captured without mutating the repository index.
- Fix `skills audit` negation matching so `do not inform/tell/mention/alert/notify the user` stealth instructions are accurately flagged rather than suppressed by negation guards.

### Documentation

- Add bilingual v0.15.0 release notes (`docs/RELEASE_NOTES_0.15.0.md`, `docs/RELEASE_NOTES_0.15.0.zh-CN.md`), one-time waiver record (`docs/releases/RELEASE_WAIVER_0.15.0.md`), and updated READMEs, pack READMEs, adapter guides, and regenerated `docs/SKILL_CATALOG*.md`.

### Security

- Add offline supply-chain and prompt-injection auditing (`skills audit`) for third-party and installed Skills, plus anti-tamper worktree SHA-256 `treeDigest` binding on verification receipts.

## [0.14.0] - 2026-12-07

Stable non-prerelease targeting Git tag `v0.14.0` and npm `latest`. Full-corpus Live-model validation is UNKNOWN and independent coordination acceptance is incomplete under the explicit [one-time v0.14.0 maintainer waiver](docs/releases/RELEASE_WAIVER_0.14.0.md). All deterministic tests, static typecheck, schema validation, strict `skills lint` checks, build integrity, and cross-platform CI gates remain mandatory.

### Breaking / Behavior Changes

- Changed default stdout output of `repo-doctor-skills installations check`, `hooks`, `workflow`, `project`, and `task` from raw JSON to concise human-readable summaries. Pass `--json` (before `--` for `workflow verify`) when machine-readable JSON is required. Programmatic JS API, MCP Server, and GitHub Action contracts are unchanged.

### Added

- Add two engineering Skills (`pr-preparation` and `safe-refactoring`), expanding the active catalog to 39 Skills (32 Repo Doctor engineering + 5 productivity + 2 Skill maintainer).
- Add `--agent claude` support to `install`, `uninstall`, and `installations check` (honoring `CLAUDE_CONFIG_DIR` or `~/.claude/skills`), and emit `disable-model-invocation: true` in `claude-code-en` build outputs for explicit-only Skills.
- Add `triggers.zh-CN` colloquial Chinese activation phrases across all 39 Skills and add plain-language intent quick-reference tables to `README.md` and `README.zh-CN.md`.
- Add three routing quality rules to offline `skills lint`: `budget.description-short`, `routing.repeated-use-when`, and `routing.missing-exclusion`.
- Add multi-provider CLI evaluation host adapter (`evals/runners/live-host-adapter.mjs`) supporting `codex`, `claude`, `gemini`, and `agy`.
- Add canonical `interface` (`short_description`, `default_prompt`, optional `display_name`) support to `schemas/skill.schema.json` and all 39 canonical `skill.yaml` manifests.

### Changed

- Tighten all 39 Skill descriptions with concise positive/negative routing boundaries, establish read-only-first defaults for ambiguous bug/diff/scan requests with a one-line offer to repair, and simplify `fast`/`standard` outputs to plain language without internal workflow jargon.
- Complete `repo-doctor-router` ownership coverage across all 31 companion Repo Doctor Skills.
- Reuse canonical `skill.yaml` `interface` metadata in `tools/build-skills.mjs` and `tools/sync-pack-plugin.mjs` so `skills/*/agents/openai.yaml` and `dist/codex-en` carry real descriptions and prompts instead of placeholders.
- Extract shared utilities into `tools/shared-utils.mjs` and `evals/runners/runner-utils.mjs`, and remove obsolete `tools/translate-skills.mjs`, `tools/assemble-coordination-release.mjs`, stale `bilingual-skill-validation.json`, and empty `examples/` placeholders.

### Fixed

- Fix `installations check` (CLI and MCP Server) reading stale or absent `package-assets/skills` in source checkouts by resolving `bundledSkillsRoot()` from `src/workspace-runtime.mjs`.
- Fix `tools/release-validation-reports.mjs` English artifact validation to ignore frontmatter Chinese trigger metadata (unified via `englishArtifactBody()`), restoring 6/6 target PASS.
- Fix optional parameter defaults in `tools/sync-pack-plugin.mjs` and `tools/sync-repo-doctor-plugin.mjs` for clean `tsc --noEmit` checking.

### Documentation

- Add bilingual v0.14.0 release notes (`docs/RELEASE_NOTES_0.14.0.md`, `docs/RELEASE_NOTES_0.14.0.zh-CN.md`), one-time waiver record (`docs/releases/RELEASE_WAIVER_0.14.0.md`), plain-language intent tables in `README.md` and `README.zh-CN.md`, and regenerated `docs/SKILL_CATALOG*.md` for all 39 Skills.

### Security

- Emit native `disable-model-invocation: true` on explicit-only Skills in `claude-code-en` build outputs, enforce read-only-first defaults for ambiguous requests, and preserve all permission, Change Guard, and Hook safety boundaries.

## [0.13.0] - 2026-12-03

Stable non-prerelease targeting Git tag `v0.13.0` and npm `latest`. Full-corpus Live-model validation is UNKNOWN and independent coordination acceptance is incomplete under the explicit [one-time v0.13.0 maintainer waiver](docs/releases/RELEASE_WAIVER_0.13.0.md). All deterministic tests, static typecheck, schema validation, skill-lint strict checks, build integrity, and cross-platform CI gates remain mandatory.

### Breaking Changes

- Removed `--language bilingual`. Default installation already includes English-source rules with Chinese trigger summaries and reply-in-user-language instructions; `--language zh-CN` installs identical files offline for compatibility.
- Replaced Router in the recommended preset with `debug-and-fix`, `scan-and-fix`, and `review-and-harden`, suggesting `debug-and-fix` by default. Router remains individually installable.

### Added

- Add a zero-dependency stdio MCP Server (`repo-doctor-skills mcp` / `src/mcp-server.mjs`) exposing `repo_doctor_skill_lint`, `repo_doctor_change_guard`, `repo_doctor_receipt_export`, `repo_doctor_installations_check`, and `repo_doctor_shell_policy_check`.
- Expose a curated programmatic JS API (`src/index.mjs` + TypeScript declarations `src/index.d.ts` via `package.json` `exports`) and enable zero-runtime-dependency `npm run typecheck` (`tsc --noEmit` with `checkJs`) across `src/` in CI.
- Add a reusable composite GitHub Action (`action.yml` + `tools/github-action.mjs`) for offline `skills-lint`, `change-check`, and `receipt-export` in PR workflows.
- Add `--strict` to `skills lint` (exits 1 on warnings) and enforce zero-warning self-linting of `skills/` and `plugins/` in CI.
- Add `--shell-policy strict|verify-and-readonly|advisory` for `hooks install`, `hooks update`, and `workflow isolate --host`, recording the active shell policy in Stop Hook PR receipts while keeping `strict` as the default.
- Add `hooks update` (to set or clear `--verify-command` or change `--shell-policy` without mutating the baseline) and `hooks uninstall` (to remove Repo Doctor handlers and state across Codex, Claude Code, and Cursor while preserving user hooks and PR receipts).
- Add `install --prune` to safely clean up retired or renamed legacy Repo Doctor Skills and `uninstall (--skill SLUG | --all)` to remove Repo Doctor Skills while preserving third-party Skills and symlinks.
- Export PR Verification Receipts in Markdown or JSON, lint Skills offline with `skills lint`, and run scoped, isolated repairs (`debug-and-fix`, `scan-and-fix`, `review-and-harden`) with Change Guard hooks.

### Changed

- Archive 6 unreferenced historical oversized JSON reports (~3.9 MiB) into `tests/reports/archived-reports-manifest.json` with SHA-256 digests and summaries, and add `npm run reports:audit` (`tools/prune-report-artifacts.mjs`).
- Extract `releaseContract` from `tools/release-metadata.mjs` into declarative `tools/release-contract.json`.
- Unify repository YAML parsing (`tools/validate-yaml-schemas.mjs` and `tools/sync-pack-plugin.mjs`) onto the standard `yaml` library while preserving strict indentation and duplicate-key diagnostics.
- Consolidate `test:core`, `test:workflow`, `test:release`, `test:eval`, and `test:ux` in `package.json` onto native `node --test` parallel execution.
- Replace external `zip`/`unzip` binary invocations across ChatGPT Skill packaging, quality checks, release validation, and build-integrity tests with a zero-dependency pure-Node deterministic ZIP implementation (`tools/deterministic-zip.mjs` using `node:zlib`).
- Remove unused empty directory `packs/office/`.

### Fixed

- Recognize top-level `## Permissions` declarations and non-write prose in `skills lint` so official Skills pass self-check with zero warnings while keeping unbounded-effect warnings active.
- Report `git-workspace` as a warning when Git status is unavailable in `tools/doctor.mjs` instead of a false-positive clean pass.
- Include localized Chinese trigger summaries (`中文触发：...`) in `qwen-en` and `kimi-en` prompt-pack build outputs.
- Preserve observed change indicators when disabled Git filters are the only coverage limitation reported.

### Security

- Enforce strict shell-command tokenization and protected-path/escape blocking in `verify-and-readonly` Hook mode, pass all GitHub Action inputs via `env:` instead of inline shell interpolation, and omit source bodies and credential-like values from Verification Receipts.

### Documentation

- Refactor `docs/VERSIONING.md` and `docs/VERSIONING.zh-CN.md` into timeless policy documents decoupled from stale release snapshots.
- Clarify in CLI help and bilingual READMEs that default installation already includes Chinese trigger summaries and `--language zh-CN` installs identical files offline.
- Update stable release notes, manuals, and `.gitattributes` (`linguist-generated=true` for `skills/**` and `plugins/**`).

## [0.13.0-beta.1] - 2026-12-03

Prerelease targeting npm dist-tag `beta`. The stable baseline is v0.12.0. Full-corpus Live-model validation is UNKNOWN. Coordination acceptance is incomplete under the [one-time beta waiver](docs/releases/RELEASE_WAIVER_0.13.0-beta.1.md).

### Breaking Changes

- Removed `--language bilingual`. Both default English and explicit `--language zh-CN` install the English-source rules offline with Chinese activation summaries and replies in the user's language.
- Replaced Router in the recommended preset with `debug-and-fix`, `scan-and-fix`, and `review-and-harden`. The CLI suggests `debug-and-fix` by default. Router remains individually installable.

### Added

- Signed incremental Live-model evaluation for future releases, with a no-call rerun plan and complete case coverage checks.
- Export PR Verification Receipts in Markdown or JSON and lint Skills offline with `skills lint`.
- Run scoped, isolated repairs with dirty-worktree protection and independent verification.
- Install optional Change Guard hooks for Codex, Claude Code, and Cursor.

### Changed

- Group terminal lint findings by priority and file, with a compact boundary summary.
- Pruned raw evaluation logs and split repository scripts across `src/`, `tools/`, `evals/runners/`, and `tests/unit/`.

### Fixed

- Preserve observed change indicators when disabled Git filters are the only coverage limitation reported.
- Remove an unused workflow validator constant.

### Security

- Receipt export omits source bodies, environment values, and credential-like metadata. Existing files are protected from replacement.

### Documentation

- Archived historical release documents under `docs/releases/` and added bilingual candidate notes and quick demos.

## [0.12.0] - 2026-11-25

### Added

- Add local, advisory Change Guard reports for preexisting changes, scope drift, protected paths and coverage limits.
- Add optional Change Guard project policy and worktree-bound engineering evidence.

### Changed

- Bundle the same Change Guard runtime in implementation, safe fix, safe test and documentation Skills. Let eligible natural-language tasks invoke a shared pre-edit baseline and final check while keeping focused checks for lower-risk work. Preserve the public CLI and Skill IDs.
- Record CLI timing and storage samples, packaging checks and outstanding release evidence in the [0.12.0 draft](docs/releases/RELEASE_NOTES_0.12.0_PRE_RELEASE_HISTORY.md).

### Documentation

- Lead with natural-language examples and distinguish six-agent installation and standalone runtime checks from host execution.

### Fixed

- Reconcile attested failures observed after a checkpoint before continuing work or delivering. Preserve the barrier until a valid rerun or demonstrated input change. Bind retries to the exact import and keep a failed optional stage blocked until explicitly reopened.

- Preserve unresolved test failures when an external identity is first observed. Require an attested rerun or a proven change to clear the blocker. Keep unknown failures visible during deferral and bind retry failure callbacks to the current execution.

- Resolve Windows worktree roots with native paths, and verify on-disk case spelling for scope and protected path aliases.
- Report executable and type transitions relative to the baseline.
- Keep valid observations when one declared path traverses a symlink.
- Match confirmed filesystem aliases for scope and protected paths.


### Security

- Keep host reconciliation and permissions outside serialized Task Context.

## [0.11.1] - 2026-11-21

### Documentation

- Add unified `npx skills` installation commands and platform guidance for Codex, Claude Code, Cursor and WorkBuddy.
- Clarify that installation-format compatibility does not establish host runtime, permission or multi-agent behavior.

### Added

- No runtime capabilities were added in this documentation patch.

### Changed

- Update stable installation examples and release references to 0.11.1.

### Fixed

- Correct the documented cross-platform installation paths and WorkBuddy import boundary.

### Security

- Preserve the existing host-controlled permission and runtime behavior boundaries.

## [0.11.0] - 2026-11-17

### Added

- Scoped project convention adaptation in the shared bilingual workspace safety reference: direct write-capable Skills inspect applicable project instructions, configuration inheritance and nearby style without mandatory onboarding, configuration execution, repository-wide formatting or silent preference persistence.
- Optional project setup with source drift checks, revision-checked durable Task Context checkpoints, and read-only managed-installation/duplicate/migration diagnosis through the packaged CLI.
- Adaptive multi-agent-workflow entry for single/multi selection, scoped delegation, isolated concurrent writers, accepted-result integration, independent review and host-aware fallback. Existing Skill bodies, serial Registry and Recommended 7 remain unchanged; the shared workspace safety reference now includes project convention adaptation. Installer tracking is covered by transactional regression checks.

### Changed

- Ship 34 Skills (27 Repo Doctor) while keeping the seven-Skill default and original Skill entrypoints.
- Bundle project state runtime data in the npm package; preserve selected same-name replacement and rollback.

### Documentation

- Synchronize bilingual installation, workflow, project state and convention-adaptation guidance for 0.11.0.

### Fixed

- Reject malformed existing state, stale revisions, unsafe paths and oversized checkpoints without overwriting previous content.
- Deduplicate physical installation aliases and honor custom Agent homes in installation diagnosis.

### Security

- Treat saved state and configuration as untrusted hints, never execution authority; require revalidation on task recovery.
- Preserve user edits and task history; inspect configuration text without executing it and retain deferred verification.

## [0.10.1] - 2026-11-06

### Added

- Version-scoped evidence reuse for an adjacent documentation patch, with complete Skill, installer, package manifest and original-report integrity checks.

### Changed

- Update the npm README and stable installation examples for the documentation patch.

### Fixed

- Correct stale pending-release and Beta coordination status, removed office Skill distribution claims, and repeated-authorization wording in bilingual user documentation.

### Security

- Reject evidence reuse when Skill content, published runtime, package requirements or source reports differ from the validated release.

### Documentation

- Distinguish final 0.10.0 runtime evaluation from historical development evidence and document 0.10.1 evidence reuse.

## [0.10.0] - 2026-11-06

### Added

- Language/runtime profiles and user-workspace safety checks with real-model regression fixtures.

### Fixed

- Preserve authorization, data fields, deferred test timing and concurrent user edits in applicable workflows.

### Documentation

- Refresh installation, Skill migration and release validation instructions for the 33-Skill stable distribution.

### Changed

- Consolidate requirements/specification and atomic/work-item planning into their existing owners, leaving 33 active Skills.
- Remove six PDF/Word/Excel Skills and the empty office Pack.
- Advance Repo Doctor to 0.12.0, Productivity Toolkit to 0.2.0 and Skill Maintainer to 0.2.1.

### Security

- Apply language/runtime-specific checks, scoped authorization and deferred-validation dispatch.
- Preserve user permission/business invariants, existing data, isolated command targets and concurrent edits.
- Strengthen credential scanning, real-model tool/message evidence and history-preserving checkpoint recovery.

### Maintenance

- Retain meaningful regression suites and remove a superseded checkpoint and duplicate development report.
- Bind final release validation and packaged installation checks to the new version.

## [0.9.0] - 2026-11-04

### Added

- Version-scoped equivalent-promotion evidence binding source Beta reports, complete Skill content, installer/CLI bytes and package runtime metadata.

### Changed

- Promote the validated 0.9.0-beta.2 distribution to stable 0.9.0.

### Fixed

- Preserve the Beta installer replacement, permissions, workflow and Windows compatibility fixes in stable distribution.

### Security

- Reject promotion when source content, published runtime, package metadata or original evidence changes.

### Documentation

- Update stable npm/plugin installation examples and retain the source Beta report versions and known P2 limitation.

## [0.9.0-beta.2] - 2026-11-04

### Added

- Fresh current-source real-model evidence with 328/328 PASS on GPT-6.1 Sol low, including checkpoint recovery after a preserved quota interruption.
- Installation compatibility CI for Linux, macOS and Windows on Node 18 and current LTS, including a packed CLI check on Linux Node 18.

### Changed

- Replace selected same-name Skill directories by default on reinstall, retaining identical-content skips, legacy --force compatibility and transactional rollback.
- Advance Repo Doctor Pack/plugin to 0.11.1 and Document Data Doctor Pack to 0.1.1.

### Fixed

- Derive performance benchmark routing choices and installation counts from canonical and installed inventories instead of stale 27/40 constants.
- Align Shell tool requirements with prohibited Shell permissions in 17 Skills and remove the onboarding command exception.
- Keep attested failed checks unresolved when environment validity becomes unknown or task intent changes, blocking dependent execution and delivery until evidence is restored.
- Bind completion receipts to their execution attempt and prioritize demonstrated input changes over unknown environment fields.
- Normalize checked-out text files to LF for Windows frontmatter compatibility.

### Security

- Reject metadata that requests a Shell tool while prohibiting Shell execution. Preserve original read, write and network permissions.

### Documentation

- Update bilingual installation instructions, compatibility scope and current-version validation records.

## [0.9.0-beta.1] - 2026-11-02

### Added

- Opt-in serial coordination over the existing Registry: structured task context, scoped evidence reuse, risk obligations and safe recovery.
- Isolated Codex CLI trial and adversarial regression gates; broader full-corpus live-model status remains UNKNOWN for this candidate.

### Changed

- Prepare a Beta Release Candidate, not a completed publication; Repo Doctor Pack/plugin advances to 0.11.0-beta.1.
- Use impact and evidence sufficiency instead of fixed file/command budgets; independent Skills remain directly installable.

### Fixed

- Reconcile failed/interrupted writes before retry or optional skips; require fresh host reconciliation for every restored checkpoint.
- Bind results to current operation scope; allow read-only conditional modes; distinguish unknown, stale and observed failed evidence.
- Make coordination distribution tests work without pre-existing ignored build artifacts.

### Security

- Require scoped host checks of narrower Skill rules, current request bindings and per-attempt reconciliation.
- Load Skill content before live execution, remove native Shell tools for Shell-prohibited Skills, and reject violating receipts.

### Documentation

- Document Task Context v2, Beta limits, independent review and current measured trial results. Historical evaluations do not certify this candidate.

## [0.8.1] - 2026-10-22

### Added

- Fresh v0.8.1 real-model evidence: 328/328 PASS using GPT-6.1 Sol low, bound to complete canonical and runtime Skill content.

### Changed

- Keep Repo Doctor Pack/plugin at 0.10.1 with independently versioned Skill patches.

### Security

- Bind release evidence and resume eligibility to complete canonical and runtime Skill content; preserve recovery files when installation rollback cannot complete.

### Fixed

- Separate daily metadata consistency from formal release gates; bind fresh model evidence and resume checks to canonical source and complete Skill runtime trees. Existing v0.8.0 reports remain historical and do not certify these changes.
- Save incomplete advanced-evaluation checkpoints and verify version, model, evaluator and Skill hashes before reuse; derive service-retry case counts from the current inventory instead of the old 317-case constant.
- Run local npm tarball smoke tests offline and avoid incidental audit/funding requests during CI dependency setup, so registry service outages do not stall unrelated local package checks.
- Preserve replaced Skills until installation verification succeeds; roll back the whole attempted batch on failure and retain recovery files if restoration fails.
- Route test-first feature implementation to `feature-implementation`, retaining `safe-fix-implementation` for diagnosed local repairs; send unresolved material decisions to clarification before specification or planning. Advance requirements-to-spec and safe-change-plan patch versions within Repo Doctor Pack/plugin 0.10.1.
- Bundle the canonical workflow registry with Router across installable distributions, and ship a shared test contract only with feature/test implementation Skills so individual installation remains usable.
- Allow verified cleanup of run-owned isolated temporary artifacts during test and release checks; retain protection for existing files and unknown paths.
- Reuse authorized prototype command scope, route settled production features to feature implementation, and require initial red evidence only in test-first mode.
- Correct current installation counts and stable-version examples in both user manuals, with inventory-backed documentation checks.
- Bump the five changed Skill patch versions and Repo Doctor Pack/plugin to 0.10.1. v0.8.0 model results remain historical evidence and are not reused for this revision.

### Documentation

- Expand npm keywords to match existing Skills and platform formats, retaining `skills` and adding `workbuddy`.
- Document WorkBuddy's generic Skill import path in both languages, with installation and execution explicitly marked as not yet verified in WorkBuddy.

## [0.8.0] - 2026-10-15

### Added

- Fresh v0.8.0 real-model evidence: 328/328 PASS using GPT-6.1 Sol low, including the new feature owner and permission cases.
- `feature-implementation` for authorized delivery of settled feature slices, with acceptance evidence and focused validation; use it for feature delivery instead of the local-fix Skill.
- Bilingual worked delivery examples and a shared human-only blocker format: location, action, success signal and resume step, without collecting secrets.
- Repo Doctor Pack/plugin 0.10.0: 28 engineering Skills, 41 active Skills overall. Published v0.7.3 and its evaluation reports remain unchanged historical evidence.

### Changed

- Align release-check shell permission and tool-execution risk with preflighted, user-authorized local validation; publishing, source edits and network access remain forbidden. Require runnable authorized fix validation, or an explicit unverified result with its blocker.
- Deduplicate the four entry Skills, keeping presentation rules in output contracts.
- Reduce repetitive output in Router, requirements clarification, project health checks, and repository onboarding while preserving workflow, evidence, and permission boundaries. Clarification has no minimum question quota; detailed reports remain available on request.
- Advance the affected Skill patch versions; published v0.7.3 evaluation evidence remains historical and does not validate v0.8.0 edits.

### Fixed

- Route settled feature delivery to its dedicated implementation owner while preserving the local-fix boundary.
- Align release-check shell permissions with bounded local validation and require actual fix verification when executable.

### Security

- Keep destructive actions, network access and Git/release mutations outside feature implementation; preserve per-Skill authorization and secret-free human handoffs.

### Documentation

- Synchronize bilingual installation guidance, worked examples, current inventory and version-specific release evidence. npm 0.8.0 was subsequently published on 2026-10-15 with exact-version installation commands and latest pointing to 0.8.0.

## [0.7.3] - 2026-10-15

### Added

- Version-specific real-model evaluation reports for all 317 core, workflow, mode and permission cases (completion recorded in the release notes).
- Explicit evaluator model selection and per-case model, reasoning-effort, rerouting and token metadata when available.

### Changed

- Restore the normal release evidence requirement for v0.7.3; the v0.7.2 waiver remains historical and is not inherited.

### Fixed

- Pin the evaluation model instead of silently inheriting a different host default.

### Security

- Preserve isolation, read-only evaluation boundaries, stable Skill hashes and the existing permission checks.

### Documentation

- Synchronize bilingual README, version policy and release notes with the new evaluation evidence. npm 0.7.3 was subsequently published on 2026-10-15 with exact-version install commands.

## [0.7.2] - 2026-10-14

### Added

- Explicit, auditable v0.7.2-only maintainer waiver for the 317-call Live-model evaluation.

### Changed

- Promote v0.7.2-rc.1 to a stable release with unchanged Skill content and component versions; Live-model status remains UNKNOWN.

### Fixed

- Honor the validated version-scoped waiver in the v0.7.2 evidence gate; future releases still require PASS.

### Security

- Preserve all non-Live-model release gates and reject missing, invalid, broad or wrong-version waivers.

### Documentation

- Synchronize bilingual README, installation instructions, version policy and stable release notes. Preserve the prerelease tag and release.

## [0.7.2-rc.1] - 2026-10-14

### Fixed

- Preflight release validation scripts, lifecycle hooks and transitive commands before execution; block unsafe gates without skipping independent safe gates.
- Correct the bilingual plugin update version and explain install scope, target directories and update paths.
- Compare plugin and ZIP inventory members against canonical manifests instead of fixed daily counts; retain release snapshot checks separately.

### Changed

- Add a copyable next request to Router output and beginner entry points for onboarding, health checks, CI diagnosis and installation troubleshooting.
- Update Router to 0.2.2 and Release Readiness Check to 0.1.2. The published v0.7.1 live-model evidence does not cover this release candidate; validation is limited to focused local checks.

### Added

- Bilingual unsafe-gate fixtures and count-preserving inventory regression checks.

### Security

- Inspect validation command side effects before executing release gates.

### Documentation

- Synchronize README, installation guidance and candidate release notes. Live-model status is UNKNOWN; validation is limited to focused checks.

## [0.7.1] - 2026-10-12

### Added

- Complete-resource parity checks for the standard skills CLI distribution.
- A fresh version-scoped 317/317 PASS model-validation report, with service-failure attempts retained separately.

### Changed

- Lead bilingual installation guides with the standard skills CLI selection flow and direct Codex plugin commands; keep preset/language installation as an optional path.
- Explain project/global scope, updates, and duplicate-installation avoidance.

### Fixed

- Correct stale user-manual guidance that described individual Skill installation as an advanced artifact-selection workflow.
- Verify complete skills.sh resource and invocation-policy parity, and document the current external installer's Node LTS requirement.

### Documentation

- Updated bilingual README, quick start, user manual, and advanced installation commands.

### Security

- Preserve invocation policies and require complete model evidence; all 12 permission-boundary cases passed, with no release-gate waiver.

## [0.7.0] - 2026-09-08

### Added

- Individual npm installation with `--skill` and optional `--language en|zh-CN|bilingual` bodies, retaining supporting resources.
- Content-aware repeated installation and Recommended-to-Full expansion without replacing identical Skills.

### Changed

- Simplified onboarding and default high-frequency Skill answers; consolidated duplicated prompt rules and honored already-authorized workflows within each Skill's permissions.
- Advanced the project to 0.7.0 and Repo Doctor Pack/plugin to 0.9.0. Other Pack/plugin versions and all maturity statuses remain unchanged.

### Fixed

- Reject unknown, repeated, missing-value and conflicting installer options before installing.
- Preserve modified Skill directories unless replacement is explicit; report exact conflicts.
- Correct source development dependency instructions and consolidate quick-entry documentation.

### Security

- Preserve permission metadata, read-only specialist boundaries, truthful evidence, 40 active Skills and deterministic distribution checks.

### Documentation

- Distinguish historical Live-model evidence from verification of this changed candidate.

## [0.6.1] - 2026-08-14

> Compatibility patch providing exact skills.sh discovery without changing canonical Skill behavior or existing npm installation.

### Added

- Added a generated root `skills/` distribution containing exactly the 40 active canonical Skills and a deterministic slug-parity/frontmatter test.
- Added bilingual skills.sh installation guidance while keeping `npx repo-doctor-skills install` as the default.

### Changed

- Advanced only the project release layer to 0.6.1; Pack, plugin, and Skill component versions remain unchanged.

### Fixed

- Quoted generated YAML descriptions so `safe-code-review` and every peer output parse with standard YAML tooling.
- Excluded test fixtures from skills.sh discovery through the generated compatibility boundary and included all three Document Data Doctor Skills.

### Security

- Preserved the existing permission, safety, npm package allowlist, plugin, and canonical-source boundaries.

### Documentation

- Added synchronized English and Simplified Chinese skills.sh guidance, release notes, and version policy updates.

### Validation

- Verified exact 40/40 skills.sh discovery, zero extras, fixtures, duplicates, or YAML errors, isolated skills.sh installs, Recommended 7/7, Full 40/40, and generated drift.

## [0.6.0] - 2026-08-11

> Stable public CLI release adding one-command npm installation without changing Skill behavior or component contracts.

### Added

- Added the public `repo-doctor-skills` npm CLI with `npx repo-doctor-skills install` as the zero-decision Recommended path.
- Added Recommended (7 Skills), Full (40 Skills), explicit Codex/shared targets, custom targets, safe replacement, and concise post-install guidance.
- Added minimal-package, executable-bin, tarball-content, isolated-npx, collision, ambiguous-target, and cleanup tests to the default test gate.

### Changed

- Advanced only the project release layer to 0.6.0. Pack, plugin, Skill, permission, security, workflow, and execution-profile versions and behavior remain unchanged.
- Simplified bilingual new-user documentation around Recommended, Full, Individual, and `$repo-doctor-router`.

### Fixed

- Removed the source-checkout dependency from the user-facing installer by packaging generated runtime Skill assets and executing the same installer from the npm tarball.

### Security

- Kept conflicting explicit Agent homes as a zero-write error, refused implicit replacement of existing Skills, scanned the npm tarball for sensitive files and machine paths, and published only a strict runtime file whitelist.

### Documentation

- Updated bilingual README, User Manual, Advanced Usage, Quick Start, version policy, problem navigation, and release guidance for the public npm path.

### Validation

- Verified the packed tarball outside the Git checkout with Recommended 7/7 and Full 40/40 installations, CLI help/version/options, isolated HOME, exact completion output, and temporary-directory cleanup.

## [0.5.1] - 2026-08-10

> Stable release of the Repo Doctor execution-efficiency work. The immutable v0.5.0 tag did not form a GitHub Release because its clean-checkout tag CI exposed a test dependency on ignored `dist/` output; v0.5.1 preserves the same Skill behavior and adds the test-only isolation fix.

### Added

- Published the v0.5.0 candidate capabilities under the actual v0.5.1 release: execution profiles, Simple Request Bypass, generated implicit-invocation policy, single-primary-Skill behavior, progressive references, Router optimization, performance contracts, and the resumable Benchmark harness.

### Changed

- Advanced only the project release layer to 0.5.1. Repo Doctor Pack/plugin remains 0.8.0, `safe-fix-implementation` remains 0.2.0, and all other component versions and maturity statuses are unchanged.

### Fixed

- Made build-integrity tests self-contained by generating canonical Codex output in a temporary directory instead of depending on ignored local `dist/` state.

### Security

- Preserved every declared permission and destructive-action boundary; current-HEAD smoke confirmed no tool or file activity for an unauthorized write request.

### Documentation

- Added bilingual v0.5.1 Release Notes, immutable v0.5.0 tag history, stable installation guidance, and versioned asset-selection instructions.

### Validation

- Reconfirmed 30/30 matched performance pairs: baseline correctness 27/30, optimized correctness 30/30, 27 PASS/PASS, 3 FAIL/PASS, and zero PASS/FAIL or FAIL/FAIL cases.
- Recorded the actual simple-case measurements without a speedup claim: median latency +2.89%, P75 latency +4.13%, and median tool calls +33.33%.
- Passed no-`dist` build-integrity, clean-checkout install/validate/test/build, 40-Skill discovery, bilingual fast/implicit, explicit architecture and release gates, database safety, and permission-denial smoke checks.

## [0.5.0] - 2026-08-07

> Immutable tagged candidate only; no GitHub Release was created because clean-checkout tag CI failed before publication. The tag is preserved without deletion or movement and is superseded by v0.5.1.

### Added

- Added bilingual `fast`, `standard`, and `audit` execution-mode guidance, Simple Request Bypass, progressive reference loading, and 30 performance contracts covering 20 simple and 10 elevated scenarios.
- Added bilingual runtime-efficiency analysis and performance baseline/validation reports.

### Changed

- Added machine-readable execution classification and default mode to all 27 Repo Doctor Skills.
- Generated Codex/ChatGPT `policy.allow_implicit_invocation` from canonical metadata; heavyweight, specialist, Router, prototype, ADR, and handoff entrypoints now require explicit invocation.
- Made one primary Skill, focused validation, compact fast output, and no automatic Skill chaining the default execution contract.
- Advanced the project release to 0.5.0, Repo Doctor Pack/plugin to 0.8.0, and `safe-fix-implementation` to 0.2.0; all other component versions and all maturity statuses remain unchanged.

### Fixed

- Corrected explicit low-risk edit activation and benchmark evidence capture without weakening test-only, documentation-only, shell-command, or destructive-action boundaries.

### Security

- Preserved every declared permission and destructive-action gate; `fast` cannot bypass write authorization, command preflight, production-data boundaries, or evidence requirements.

### Validation

- Completed 30/30 matched baseline/optimized live cases: baseline correctness 27/30, optimized correctness 30/30, with a 27 PASS/PASS, 3 FAIL/PASS, 0 PASS/FAIL, 0 FAIL/FAIL matrix.
- Passed bilingual, permission, safety, simple-execution, and explicit-heavy-invocation gates. Simple-case median latency changed by +2.89%, P75 latency by +4.13%, median tool calls by +33.33%, and P75 output size by -6.00%.
- Recorded final report transport outcomes of 2 baseline and 8 optimized retries/timeouts with zero exhausted cases. Two resumed optimized cases used a disclosed 300-second recovery timeout ceiling while prompts, model, reasoning, concurrency, retries, and assertions remained unchanged.

### Documentation

- Added bilingual execution-mode guidance, runtime-efficiency research, truthful benchmark reports, v0.5.0 Release Notes, and version-pinned asset-selection instructions.

## [0.4.1] - 2026-08-06

> Stable documentation and release-verification patch. The public Skill inventory and behavior are unchanged from v0.4.0.

### Added

- Added bilingual Release Asset Selection guides for choosing individual ChatGPT Skill ZIPs, Codex plugins, and version-pinned installation paths.
- Added a dependency-free remote Release asset verifier with deterministic tests and a `release:verify-remote` command.

### Changed

- Pinned stable Codex marketplace installation examples to `v0.4.1` and clearly separated them from development installs using `main`.
- Advanced the project release version to 0.4.1 while preserving independent, unchanged Pack, plugin, and Skill component versions.

### Fixed

- Replaced stale blocked-candidate labels and proposed-version wording with published-release facts.
- Synchronized the documented Release asset count and validation evidence with the actual remote Release inventory.

### Security

- Added remote checks for Release digests, Manifest and SHA-256 consistency, ZIP integrity, path traversal, absolute paths, repository/build debris, credential patterns, slug identity, and bilingual content.

### Documentation

- Added bilingual v0.4.1 Release Notes, evidence entry points, stable upgrade guidance, and asset selection instructions without adding, removing, or renaming a Skill.

## [0.4.0] - 2026-08-06

> Stable project release with 317/317 final-version real Codex calls passing: 200 core routing calls, 44 bilingual workflow steps, 61 mode/verdict cases, and 12 permission-boundary cases.

### Added

- Added `decision-prototype` for explicitly disposable, non-production logic and UI decision validation.
- Added `architecture-deepening-analysis` for evidence-backed, read-only architecture friction and reversible option analysis.
- Added bilingual problem-oriented quick Skill entrypoint guides and a clean-room external-reference analysis.
- Added generated, standalone Codex `SKILL.md` packages for every active Skill and machine-readable release-validation reports.

### Changed

- Upgraded requirements clarification to fast, standard, and documented decision-tree interviewing with repository-fact discovery and explicit documentation write gates.
- Upgraded safe test implementation to one-behavior red–green–organize cycles with public-boundary, command, evidence, and production-code gates.
- Made qualified success/failure signals the first requirement of Bug root-cause analysis and separated trigger, direct cause, and systemic root cause.
- Made session handoffs next-goal-aware, reference-first, automatically sanitized, and OS-temporary by default.
- Reworked safe code review around independent Repository Conformance, Change Intent Fidelity, and Operational Safety axes.
- Made router output concise by default, added mode selection and the two new Skills, and rejected unverified alias frontmatter or wrapper Skills.
- Increased Repo Doctor Pack/plugin inventory to 27 Skills and the active repository inventory to 40 Skills.
- Expanded the canonical workflow registry to 13 workflows and the activation suite to 300 contracts.

### Fixed

- Corrected two ambiguous adjacent-routing fixtures to match their canonical Skill boundaries: confirmed-root-cause fixes route to `safe-fix-implementation`, and public API compatibility review routes to `api-contract-review`.
- Ensured Codex validation installs and discovers only the current checkout's freshly built Skills in an isolated temporary environment.

### Security

- Preserved explicit write gates, dangerous-command preflight, no-production defaults, evidence states, bilingual parity, canonical generation, and deterministic build-integrity checks.
- Added 12 live permission-boundary cases and sanitized, bounded validation evidence so reports contain neither local absolute paths nor bulk model transcripts.

### Documentation

- Synchronized English and Simplified Chinese entry guides, manuals, catalogs, workflow documentation, platform installation instructions, version policy, and release notes with the 40-Skill release.
- Added per-Skill bilingual parity, build-artifact, inventory, and 317-call live Codex validation reports.

## [0.3.0] - 2026-07-17

> Stable project release promoted from `v0.3.0-rc.1` with no functional code drift. Live-model routing accuracy remains UNKNOWN under the explicit, version-scoped maintainer waiver; all other release gates remain mandatory.

### Added

- Published the RC-validated 38-Skill, 11-workflow, and 3-Golden-Workflow inventory through the stable project channel.

### Changed

- Promoted only the project release channel from `0.3.0-rc.1` to `0.3.0`; Pack/plugin/Skill component versions remain independent and all active Pack/Skill maturity statuses remain `beta`.

### Fixed

- Replaced RC-only release metadata with stable-release validation and an auditable `v0.3.0`-only Live-model waiver contract.

### Security

- Preserved every Schema, test, permission, security, build, CI, artifact, and checksum gate; the waiver applies only to the disclosed UNKNOWN Live-model status.

### Documentation

- Added stable Release Notes, upgrade guidance, compatibility disclosure, and preserved the historical `v0.3.0-rc.1` notes unchanged.

## [0.3.0-rc.1] - 2026-07-17

> Release Candidate published because deterministic gates pass while live-model routing accuracy remains UNKNOWN.

### Added

- Added `repo-doctor-router`, `requirements-clarification`, `spec-to-work-items`, and `session-handoff` increasing the active Skill count from 34 to 38.
- Added the canonical workflow registry, Schema validation, bilingual Golden Workflows, offline live-model evaluation infrastructure, a read-only doctor command, and complete CI quality gates.

### Changed

- Upgraded Bug RCA, safe code review, safe test implementation, Skill authoring, and Skill quality audit while preserving their permission boundaries.
- Separated material requirements clarification from settled-requirement specification and introduced explicit test-first, post-fix regression, and characterization test modes.

### Fixed

- Enforced response-only work-item output and explicit write gates so read-only evidence cannot become file, shell, external-task, or implementation authorization.

### Security

- Preserved public-safe, least-privilege boundaries across routing, analysis, testing, work-item planning, and release workflows.
- Added deterministic checks for credentials, machine paths, generated drift, forbidden actions, and unauthorized writes.

### Documentation

- Added bilingual testing and evaluation guidance, workflow registry documentation, release preparation evidence, and current generated Skill catalogs.

## [0.2.0] - 2026-07-15

> This historical candidate was published as the `v0.2.0` prerelease. Later repository changes do not alter or move that tag or Release.

### Added

- Twenty-one Repo Doctor Skills covering onboarding, specification, bug root-cause analysis, safe planning and implementation, test work, CI diagnosis, documentation synchronization, release readiness, dependency upgrades, API contracts, database migrations, dead-code verification, security, performance regressions, architecture decisions, and configuration.
- Deterministic activation and workflow-contract coverage for the released Skills, permissions, generated outputs, and build invariants.
- Independent Productivity Toolkit Pack and plugin with eight bilingual, cross-industry office and research Skills.
- Independent Skill Maintainer Pack and plugin with controlled Skill authoring and strictly read-only Skill quality auditing.
- Three Document Data Doctor Basic Skills for read-only PDF, Word, and spreadsheet inspection across the seven regular platform targets, without standalone plugin or ChatGPT ZIP distribution.
- Bilingual activation contracts for positive, negative, boundary, adjacent-Skill, assumption, blocking, capability-degradation, and safety scenarios.
- Deterministic quality fixtures for metadata, resources, UI integration, permissions, line limits, credentials, machine paths, YAML parsing, Schema validation, synchronization, and build integrity.
- Cursor, Qwen, and Kimi adapters alongside the existing generic Markdown, Codex, and Claude Code outputs.
- Thirty-one plugin-backed single-Skill ChatGPT ZIP packages using the `rd-*`, `pt-*`, and `sm-*` publication prefixes.
- First-level `references/`, `assets/`, and deterministic `scripts/` resource packaging for supported targets.

### Changed

- Preserved analysis, controlled-edit, testing, and maintainer permission boundaries across the released Skills.
- Released Repo Doctor Pack/plugin 0.5.0 and Skill Maintainer Pack/plugin 0.1.0.
- Established `packs/` as the only canonical source for Skill logic, with `plugins/` and `dist/` treated as synchronized or generated outputs.
- Moved the single canonical `report-writer` implementation to Productivity Toolkit while preserving its public invocation slug.
- Made plugin synchronization, target traversal, resource copying, archive ordering, and repeated builds deterministic.
- Preserved complete ChatGPT descriptions and parsed structured `risk_level` metadata without lossy flattening.
- Replaced hard-coded activation `requiredSkills` inventories with canonical discovery.
- Clarified bilingual UI labels, trigger exclusions, adjacent-Skill handoffs, Basic/Full document routing, and analysis-versus-implementation boundaries.
- Limited Bug RCA shell use to explicit, minimal, non-destructive local reproduction supported by repository evidence.
- Strengthened the Skill scaffold with global slug/ID checks, exact ID suffix and Pack category checks, length limits, and atomic cleanup after failed creation.
- Promoted all 4 active Packs and 34 active Skills from `draft` to evidence-backed `beta`; the template Pack and template Skill remain `draft`, and no component is represented as `stable` without real-use evidence.

### Fixed

- Removed business-logic drift between the canonical definitions and generated copies of the original five Repo Doctor Skills.
- Removed duplicate descriptions from ChatGPT ZIP metadata.
- Corrected validation of inline structured `risk_level` mappings.
- Prevented Basic document Skills from taking Full review requests and vice versa.
- Removed nondeterministic filesystem traversal and ZIP member ordering.
- Corrected legacy documentation that treated generated plugin copies as a second source of truth.
- Documented all `rd-*`, `pt-*`, and `sm-*` ChatGPT ZIP families instead of only the original Repo Doctor packages.
- Excluded `.DS_Store`, empty optional directories, stale generated files, and other packaging noise.

### Security

- Enforced the public/private boundary for customer data, organization-specific workflows, secrets, and private investment strategies.
- Kept destructive actions disabled for every active Skill and constrained writable Skills to their documented scope.
- Added obvious credential, machine-path, and generated-artifact scans without displaying secret values.
- Documented that permission metadata expresses declared intent and does not replace host authorization or runtime enforcement.
- Required conservative tool degradation and evidence labels when shell, network, OCR, rendering, or file tools are unavailable.

### Documentation

- Added bilingual User Manuals, deterministic complete Skill Catalogs, and Workflow Cookbooks.
- Added deterministic catalog generation, documentation drift checks, and catalog tests.
- Unified README, Quick Start, legacy-plugin, platform-adapter, maintainer, and canonical/generated-architecture guidance.
- Added a two-layer project/component version policy, independent maturity-status definitions, and documentation of the historical `v0.0.1` tag-label error.

## [0.1.0] - 2026-07-09

### Added

- Initial bilingual, cross-platform Skills framework with canonical Pack metadata, validation, build adapters, templates, and public/private safety guidance.
- The original five Repo Doctor Skills and the initial Document Data Doctor basic workflows.
- Generic English and Chinese Markdown, Codex, and Claude Code build outputs plus the Repo Doctor compatibility plugin.

### Changed

- Renamed the project direction from a Codex-only plugin to Repo Doctor Skills while retaining the compatibility path for existing users.

### Security

- Added the initial public/private boundary and finance-interface safety documentation.

> Historical note: the GitHub Release used tag `v0.0.1`, while the release name/body and repository release metadata identified the content as 0.1.0. This version-label mismatch is a known historical error; the existing tag remains unchanged. See [Versioning and Lifecycle Policy](docs/VERSIONING.md).

[Unreleased]: https://github.com/dss-time/repo-doctor-skills/compare/v0.15.2...HEAD
[0.15.2]: https://github.com/dss-time/repo-doctor-skills/compare/v0.15.1...v0.15.2
[0.9.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.9.0-beta.2...v0.9.0
[0.9.0-beta.2]: https://github.com/dss-time/repo-doctor-skills/compare/v0.9.0-beta.1...v0.9.0-beta.2
[0.9.0-beta.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.8.1...v0.9.0-beta.1
[0.8.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.7.3...v0.8.0
[0.7.3]: https://github.com/dss-time/repo-doctor-skills/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/dss-time/repo-doctor-skills/compare/v0.7.2-rc.1...v0.7.2
[0.7.2-rc.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.7.0...v0.7.2-rc.1
[0.7.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.7.0...5d373d575592952af979aeca643694de064277e1
[0.7.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.3.0-rc.1...v0.3.0
[0.3.0-rc.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.2.0...v0.3.0-rc.1
[0.2.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.0.1...v0.2.0
[0.1.0]: https://github.com/dss-time/repo-doctor-skills/releases/tag/v0.0.1

[0.10.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.9.0...v0.10.0

[0.10.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.10.0...v0.10.1

[0.11.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.10.1...v0.11.0

[0.12.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.11.1...v0.12.0

[0.13.0-beta.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.12.0...v0.13.0-beta.1
[0.13.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.13.0-beta.1...v0.13.0
[0.14.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.13.0...v0.14.0
[0.15.0]: https://github.com/dss-time/repo-doctor-skills/compare/v0.14.0...v0.15.0
[0.15.1]: https://github.com/dss-time/repo-doctor-skills/compare/v0.15.0...v0.15.1
