# Repo Doctor v0.14.0 Stable Release

[简体中文](RELEASE_NOTES_0.14.0.zh-CN.md)

This is a stable non-prerelease targeting Git tag `v0.14.0` and npm dist-tag `latest`. Full-corpus Live-model validation is **UNKNOWN** and independent coordination acceptance is **incomplete** under the explicitly authorized [one-time v0.14.0 maintainer waiver](releases/RELEASE_WAIVER_0.14.0.md). All deterministic unit tests, static typecheck (`tsc --noEmit`), schema validation, strict `skills lint`, build integrity, and cross-platform CI checks pass.

## Highlights

- **39 Active Skills (+2 Engineering Skills)**: Added `pr-preparation` (read-only pre-PR branch hygiene, receipt aggregation, and PR description drafting) and `safe-refactoring` (behavior-preserving structural refactoring under test protection).
- **Colloquial Trigger UX & Plain-Language Outputs**: Rewrote all 39 Skill descriptions with concise positive/negative routing boundaries and natural Chinese colloquial trigger phrases (`triggers.zh-CN`), added read-only-first defaults for ambiguous bug/diff/scan requests with a one-line follow-up offer to repair, removed internal workflow jargon from default `fast`/`standard` responses, completed `repo-doctor-router` coverage, and added plain-language intent quick-reference tables to README.
- **Claude Code Install & Native Invocation Guards**: Added `--agent claude` to `install`, `uninstall`, and `installations check` (supporting `CLAUDE_CONFIG_DIR` / `~/.claude/skills`), and emitted `disable-model-invocation: true` in `claude-code-en` build outputs for explicit-only Skills.
- **Human-Readable State CLI & Stricter Skill Linter**: Switched `installations check`, `hooks`, `workflow`, `project`, and `task` CLI commands to concise human-readable summaries by default (keeping `--json` for machine parsing); fixed `installations check` source comparison in source checkouts via `bundledSkillsRoot()`; added `budget.description-short`, `routing.repeated-use-when`, and `routing.missing-exclusion` to `skills lint` (0 errors / 0 warnings across all 39 published Skills).
- **Single-Source Metadata & Cleaner Architecture**: Consolidated `short_description` and `default_prompt` into canonical `skill.yaml` `interface:` metadata, extracted shared utilities (`tools/shared-utils.mjs`, `evals/runners/runner-utils.mjs`), added a multi-provider eval host adapter (`codex`/`claude`/`gemini`/`agy`), and removed obsolete scripts and stub directories.

## Behavior / Breaking Changes

- **CLI Default Output Format**: `repo-doctor-skills installations check`, `hooks`, `workflow`, `project`, and `task` now output human-readable summaries on stdout by default. Scripts or automation that parse JSON from stdout must pass `--json` (for `workflow verify`, place `--json` before `--`). The programmatic JS API (`src/index.mjs`), MCP Server (`repo-doctor-skills mcp`), and GitHub Action (`action.yml`) remain unchanged.

See [README](../README.md) · [Change Guard Demo](guides/change-guard-demo.md) · [CHANGELOG](../CHANGELOG.md).
