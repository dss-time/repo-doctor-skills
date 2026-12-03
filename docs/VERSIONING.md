# Versioning and Lifecycle Policy

[简体中文](VERSIONING.zh-CN.md)

Repo Doctor Skills keeps **project release versions**, **component versions**, and **maturity statuses** separate. A matching number in two places does not imply a shared lifecycle.

This document defines the standing versioning policy only. For live snapshots, consult the authoritative sources directly:

- Current project version and channel: [package.json](../package.json) and [CHANGELOG.md](../CHANGELOG.md).
- Current Pack, plugin, and Skill versions, counts, and maturity: [Skill Catalog](SKILL_CATALOG.md) and canonical manifests under `packs/`.
- Per-release evidence, promotions, and waivers: [release archive](releases/).

## 1. Project release version

The project release version covers the repository-level release as a whole. `package.json` is the authoritative metadata; the Git tag, GitHub Release, formal `CHANGELOG.md` section, and release notes must agree on the same version.

Every release must:

- use the tag format `v<project-version>`;
- keep the tag, GitHub Release name, `package.json` version, `CHANGELOG.md` heading, and release notes consistent;
- treat a release as published only after the external release action succeeds.

### Evidence reuse for promotions and documentation patches

- **Equivalent promotion** (e.g., promoting a beta candidate to stable): may reuse the source candidate's evaluation reports with their original versions intact only when the release gate verifies identical `packs/`/`skills/` content, installer and CLI bytes, package manifest (except version), and evidence digests.
- **Adjacent documentation patch**: may reuse unchanged runtime and source-bound evidence under the same byte-level verification rules. Any change to Skill content, runtime code, or installer bytes blocks reuse and requires fresh evaluation.

## 2. Component versions

Packs, plugins, and Skills evolve independently from the project release version:

- a Pack version describes that Pack's public component contract;
- a plugin generated from a Pack must share that exact Pack version;
- a Skill version describes that Skill's own contract (`skill.yaml`) and need not match its Pack version;
- a project release may ship unchanged components without bumping their component versions;
- marketplace entries inherit versions from plugin manifests, and ChatGPT ZIP packages carry no separate embedded version field.

Do not mechanically set every component version to the project version. Update a component version only when its own contract changes, then regenerate plugins, catalogs, and platform outputs from `packs/`.

## 3. Maturity status

Maturity status is independent of both version layers:

- `draft`: incomplete or under maintainer review; excluded from public release counts unless active-status rules allow local builds.
- `beta`: validated by repository contracts and usable for real tasks, but still gathering broad public-use or Live-model routing evidence before `stable`. Beta does not mean unusable.
- `stable`: a mature public interface backed by compatibility and real-use evidence. Stable does not mean bug-free or risk-free.
- `deprecated`: retained only for compatibility and excluded from new active routing.

A Pack's maturity must not exceed the least mature active Skill it contains. Template Packs and template Skills remain `draft`, are excluded from active counts, and are never published as plugins or standalone ZIPs. Promoting a project release channel to `stable` does not automatically promote component maturity.

## 4. Semantic Versioning decisions

Apply [Semantic Versioning](https://semver.org/) independently at the appropriate layer:

- **patch**: backward-compatible fixes or documentation patches without new public capability;
- **minor**: backward-compatible Skills, Packs, platform outputs, CLI options, or user capabilities;
- **major**: incompatible public invocation, schema, Pack-format, or component-contract changes.

Repo Doctor Skills is currently pre-1.0. Moving to `1.0.0` requires an explicit product decision.

## 5. Release checks

Before formal publication, confirm all of the following:

1. Project version agrees across `package.json`, the intended tag, release notes, and `CHANGELOG.md`.
2. Each Pack version agrees with its generated plugin manifest.
3. Skill versions are valid SemVer and change only with their own contracts.
4. Pack and Skill maturity decisions have evidence; templates and `deprecated` items stay excluded from active distribution.
5. Generated catalogs, plugins, platform outputs, and ChatGPT ZIPs are rebuilt deterministically from `packs/`.
6. Validation, unit tests, documentation checks, and repeated-build determinism checks pass.
7. Publication, commit, push, and tagging remain separate, explicitly authorized actions.

## 6. Historical milestones and immutable tag exceptions

Historical tags are preserved immutably and are never deleted, moved, or recreated:

- **`v0.0.1` label exception (`0.1.0` baseline)**: The 2026-07-09 GitHub Release used tag `v0.0.1`, while `package.json`, Pack/Skill metadata, and release notes identified the project content as `0.1.0` (with the Repo Doctor plugin already at component version `0.2.0`). Treat `0.1.0` as the historical project baseline while preserving `v0.0.1` unchanged.
- **Immutable early tags**: `v0.2.0`, `v0.3.0-rc.1`, `v0.3.0`, `v0.4.0`, and `v0.4.1` remain immutable historical milestones.
- **`v0.5.0` / `v0.5.1` clean-build fix**: The immutable `v0.5.0` tag exposed a clean-checkout build-integrity test dependency on ignored `dist/` files, so no GitHub Release was published for `v0.5.0`; `v0.5.1` kept identical Skill behavior with the test isolation fix.
- **Public CLI & distribution milestones**: `0.6.0` introduced the public npm CLI and Recommended/Full presets; `0.6.1` fixed `skills.sh` YAML compatibility and distribution parity. Detailed notes for all later releases live in [docs/releases/](releases/).
