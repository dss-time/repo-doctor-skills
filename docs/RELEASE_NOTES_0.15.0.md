# Repo Doctor v0.15.0 Stable Release

[简体中文](RELEASE_NOTES_0.15.0.zh-CN.md)

This is a stable non-prerelease targeting Git tag `v0.15.0` and npm dist-tag `latest`. Full-corpus Live-model validation is **UNKNOWN** and independent coordination acceptance is **incomplete** under the explicitly authorized [one-time v0.15.0 maintainer waiver](releases/RELEASE_WAIVER_0.15.0.md). All deterministic unit tests, static typecheck (`tsc --noEmit`), schema validation, strict `skills lint`, strict `skills audit`, build integrity, and cross-platform CI checks pass.

## Highlights

- **Path-Scoped Repo Scars**: Added `.repo-doctor/scars.json` (`src/repo-scars.mjs`), CLI (`repo-doctor-skills scars add|list|match|remove`), MCP (`repo_doctor_scars`), and automatic `PostToolUse` Hook wakeup. Historical traps and invariants are surfaced only when matching files are touched — zero global prompt bloat, with optional `--shared` Git tracking.
- **Skills Ecosystem Firewall & Context Tax Auditor**: Added offline `repo-doctor-skills skills audit [PATH ... | --installed] [--strict] [--json]` (`src/skill-audit.mjs`), MCP (`repo_doctor_skill_audit`), and GitHub Action `mode: skills-audit` to detect hidden Bidi/Tag Unicode prompt injection, `curl | sh` and obfuscated execution scripts, sensitive host credential-store targeting, cross-library positive-intent collisions, and per-turn frontmatter context token tax.
- **One-Command Onboarding & Native Read-Only Subagents**: Added `repo-doctor-skills init [--host auto|claude|cursor|codex] [--shared-scars] [--subagents] [--apply]` (`src/repo-init.mjs`) to preview or merge project MCP configs and optional read-only Claude subagents (`rd-readonly-scanner`, `rd-independent-verifier`) without overwriting user settings.
- **Surgical Dirty-Worktree Backport & Anti-Tamper Receipts**: Added `repo-doctor-skills workflow apply --id <id> [--apply]` (`applyIsolatedWorkflow`, MCP `repo_doctor_workflow_apply`) to backport verified isolated fixes into dirty main worktrees with hunk-level non-overlap checks and `.repo-doctor/patches/<id>.patch` conflict fallback; bound `workflow verify` and `receipt export` to a post-change worktree SHA-256 `treeDigest` so any post-verify edit automatically downgrades receipts to `STALE` (`edited_after_verify`).
- **Core 7 Skill Refinements & Tiered Release Gate**: Upgraded the 7 Recommended core Skills with concrete engineering anti-pattern anchors, session reference deduplication, Repo Scars checks, and same-session authorized repair transitions; added `CORE_VERIFIED` tiered Live-model release gate support in `tools/release-metadata.mjs`.

See [README](../README.md) · [Change Guard Demo](guides/change-guard-demo.md) · [CHANGELOG](../CHANGELOG.md).
