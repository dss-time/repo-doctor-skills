# Repo Doctor v0.15.2

[简体中文](RELEASE_NOTES_0.15.2.zh-CN.md)

This stable release targets Git tag `v0.15.2` and npm `latest`. It includes Repo Doctor Pack 0.15.1 and 39 Skills across three Packs.

## Changes

- Workflow retries require fresh approval after a write receipt is reused. The coordinator rejects ambiguous paths and malformed evidence claims in restored tasks.
- Ten Skills that edit files and run commands now include an offline Change Guard entry point. The JSON output includes a content fingerprint for comparing repository state before and after a change.
- Bundled `verify` shares records with `workflow verify`. After a post-test edit, `check` reports stale verification and exits nonzero.
- Guarded workflows recheck the destination project's HEAD, policy and protected paths before preview and apply. If those checks fail, review the changes in the isolated workspace before retrying.
- Guard evaluations distinguish command execution from documentation searches and compare the full contents of an existing draft when testing overlapping edits.
- Release asset preparation requires a new or empty output directory. Choose a fresh directory on each retry. Historical release waivers apply only to their original contents.

## Verification

Live-model status is **CORE_VERIFIED**. All 91 cases involving Recommended Skills passed, with 49 fresh results and 42 reused from signed evidence. All five coordination turns passed. Independent review recorded four P2 findings involving historical receipts, read-only recovery, delivery deferral records and malformed evidence references. Coverage is limited to the Recommended set and its dependencies.

Small blind trials cannot establish a 95% trigger rate or a false-positive rate below 5%.

[Change Guard guide](TESTING_AND_EVALUATION.md#change-guard-preflight) · [Changelog](../CHANGELOG.md)
