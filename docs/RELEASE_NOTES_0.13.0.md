# Repo Doctor v0.13.0 Stable Release

[简体中文](RELEASE_NOTES_0.13.0.zh-CN.md)

This is a stable non-prerelease targeting Git tag `v0.13.0` and npm dist-tag `latest`. Full-corpus Live-model validation is **UNKNOWN** and independent coordination acceptance is **incomplete** under the explicitly authorized [one-time v0.13.0 maintainer waiver](releases/RELEASE_WAIVER_0.13.0.md). All deterministic unit tests, static typecheck (`tsc --noEmit`), schema validation, strict `skills lint`, build integrity, and cross-platform CI checks pass.

## Highlights

- **Guarded Repair & Host Hooks**: Run scoped, isolated repairs (`debug-and-fix`, `scan-and-fix`, `review-and-harden`) with Codex, Claude Code, and Cursor Hooks, including `hooks update`, `hooks uninstall`, and tiered `--shell-policy strict|verify-and-readonly|advisory`.
- **PR Verification Receipts & Strict Skill Lint**: Export Markdown or JSON PR Verification Receipts and lint `SKILL.md` files offline with `skills lint [--strict] [--json]` (0 errors / 0 warnings across all 37 published Skills).
- **Lifecycle CLI**: Clean up retired legacy Skills with `install --prune`, uninstall cleanly with `uninstall (--skill SLUG | --all)`, and install English-source rules with built-in Chinese triggers offline by default.
- **Ecosystem & Engineering**: Reusable composite GitHub Action (`action.yml`), zero-dependency stdio MCP Server (`repo-doctor-skills mcp`), curated programmatic JS API + TypeScript types (`src/index.mjs`, `src/index.d.ts`), pure-Node deterministic ZIP packaging (`node:zlib`), unified `yaml` parsing, and parallel `node --test` suites.

## Breaking changes

- Removed `--language bilingual`. Default installation already includes English rules with Chinese trigger summaries; `--language zh-CN` installs identical files offline for compatibility.
- The recommended preset defaults to `debug-and-fix`, `scan-and-fix`, and `review-and-harden` (with `repo-doctor-router` still individually installable).

See [README](../README.md) · [Change Guard Demo](guides/change-guard-demo.md) · [CHANGELOG](../CHANGELOG.md).
