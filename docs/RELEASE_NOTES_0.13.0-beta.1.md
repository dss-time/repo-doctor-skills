# Repo Doctor v0.13.0-beta.1 Release Candidate

[简体中文](RELEASE_NOTES_0.13.0-beta.1.zh-CN.md)

This prerelease targets Git tag `v0.13.0-beta.1` and npm dist-tag `beta`. After publication, opt in with `npm install repo-doctor-skills@beta`. The public stable baseline stays at `v0.12.0`. Full-corpus Live-model validation is **UNKNOWN**. Coordination acceptance is **incomplete**. The earlier scoped run passed the simple and workflow cases, while `review-core` was blocked. The maintainer authorized a [one-time waiver for the coordination gate](releases/RELEASE_WAIVER_0.13.0-beta.1.md).

## Breaking changes

- The installer rejects `--language bilingual`. Use the default install or `--language en`. The offline `--language zh-CN` option installs the same English-source rules with Chinese trigger summaries and instructions to reply in the user's language. No translation API key is required.
- The recommended preset now includes `debug-and-fix`, `scan-and-fix`, and `review-and-harden`, with `debug-and-fix` as the default suggestion. Install `repo-doctor-router` individually if you still use it.

## Added

- Export PR Verification Receipts as Markdown or JSON with observed changes and verification limits.
- Run `skills lint` offline, with JSON diagnostics for CI.
- Scan and fix a selected issue, diagnose and fix a failure, or review and harden a diff. The workflows lock the scope, repair in a separate worktree, protect preexisting edits, and verify the result.
- Install optional Change Guard hooks for Codex, Claude Code, and Cursor to check scoped writes and export receipts for supported host events.
- Signed incremental Live-model evaluation can reuse compatible case evidence after a maintainer establishes the first signed baseline.

## Maintenance

- Pruned historical raw evaluation logs and moved historical release documents to [the release archive](releases/).
- Moved repository scripts to `src/`, `tools/`, `evals/runners/`, and `tests/unit/`. Update direct source-script invocations to the new paths.
