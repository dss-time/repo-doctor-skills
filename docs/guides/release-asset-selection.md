# Release Asset Selection Guide

[简体中文](release-asset-selection.zh-CN.md) · [Current Skill Catalog](../SKILL_CATALOG.md)

Use this guide to choose one published Repo Doctor Skills asset without inventing an aggregate package or mixing ChatGPT and Codex installation paths. Replace `<tag>` with the release tag you trust (for example, `v0.15.0`).

## Release inventory

Each stable release publishes:

- 39 versioned single-Skill ChatGPT ZIPs: 32 `rd-*` (Repo Doctor), 5 `pt-*` (Productivity Toolkit), and 2 `sm-*` (Skill Maintainer);
- `Repo-Doctor-Skills-<tag>-RELEASE_NOTES.md`;
- `Repo-Doctor-Skills-<tag>-RELEASE_MANIFEST.txt`;
- `SHA256SUMS-<tag>.txt`.

There is no all-Skills aggregate ZIP.

## Choose a single Skill ZIP

The filename identifies both the distribution family and the release tag:

| Need | Release asset | Canonical Skill |
|---|---|---|
| Diagnose and fix a failing test or error | `rd-debug-and-fix-<tag>.zip` | `debug-and-fix` |
| Route an engineering request | `rd-repo-doctor-router-<tag>.zip` | `repo-doctor-router` |
| Diagnose a local runtime bug (read-only) | `rd-bug-root-cause-analysis-<tag>.zip` | `bug-root-cause-analysis` |
| Review a code change | `rd-safe-code-review-<tag>.zip` | `safe-code-review` |
| Analyze architecture friction | `rd-architecture-deepening-analysis-<tag>.zip` | `architecture-deepening-analysis` |
| Draft an evidence-aware report | `pt-report-writer-<tag>.zip` | `report-writer` |
| Build a sourced research brief | `pt-research-brief-<tag>.zip` | `research-brief` |
| Extract actions from meeting notes | `pt-meeting-notes-to-actions-<tag>.zip` | `meeting-notes-to-actions` |
| Create a presentation outline | `pt-presentation-outline-<tag>.zip` | `presentation-outline` |
| Check cross-document consistency | `pt-content-consistency-check-<tag>.zip` | `content-consistency-check` |
| Author a repository-standard Skill | `sm-skill-authoring-<tag>.zip` | `skill-authoring` |
| Audit Skill release quality | `sm-skill-quality-audit-<tag>.zip` | `skill-quality-audit` |

Other assets follow the same published naming rule:

- `rd-<repo-doctor-slug>-<tag>.zip`;
- `pt-<productivity-slug>-<tag>.zip`;
- `sm-<skill-maintainer-slug>-<tag>.zip`.

Upload one of these ZIPs through the ChatGPT Skill interface when you need one personal Skill. The prefix prevents collisions in a growing web Skill library; it does not change the canonical repository slug.

## Single-Skill ZIP versus plugin

Use a single ZIP when:

- one ChatGPT Skill is sufficient;
- you want the smallest upload surface;
- you do not need plugin-level installation or discovery.

Use a plugin when:

- you want a complete Pack;
- you want Codex plugin discovery and canonical `$skill-name` invocation;
- you want to upgrade the Pack through one version-pinned marketplace source.

The repository publishes three plugins: `repo-doctor`, `productivity-toolkit`, and `skill-maintainer`.

## ChatGPT ZIPs and Codex

The versioned ZIP assets are ChatGPT upload packages. Do not pass a ZIP filename to `codex plugin marketplace add`, and do not describe direct ZIP import as a supported Codex plugin installation.

For Codex, use one of the repository-supported paths:

1. install a complete plugin from the tagged marketplace source; or
2. install Skills with `npx repo-doctor-skills install --agent codex` (or build from a trusted tag with `npm run build` and use `dist/codex-en/skills/<slug>/`).

Stable marketplace source (replace `<tag>` with the release tag, e.g. `v0.15.0`):

```bash
codex plugin marketplace add dss-time/repo-doctor-skills --ref v0.15.0
```

Development source, only for testing the latest `main`:

```bash
codex plugin marketplace add dss-time/repo-doctor-skills --ref main
```

The current Codex CLI supports `--ref` for Git marketplace sources.

<a id="verify-release-metadata"></a>
## Verify the Release Manifest and SHA-256

Download the selected ZIP together with the formal metadata assets:

```bash
TAG=v0.15.0
gh release download "$TAG" \
  -R dss-time/repo-doctor-skills \
  -p "rd-debug-and-fix-$TAG.zip" \
  -p "Repo-Doctor-Skills-$TAG-RELEASE_MANIFEST.txt" \
  -p "SHA256SUMS-$TAG.txt"
```

`SHA256SUMS-<tag>.txt` covers all published Skill ZIPs. If only one ZIP is present locally, verify that file against its matching line:

```bash
expected=$(awk -v f="rd-debug-and-fix-$TAG.zip" '$2 == f { print $1 }' "SHA256SUMS-$TAG.txt")
actual=$(shasum -a 256 "rd-debug-and-fix-$TAG.zip" | awk '{ print $1 }')
test -n "$expected" && test "$expected" = "$actual"
```

To verify the complete remote Release, use the repository verifier:

```bash
npm run release:verify-remote -- --tag "$TAG"
```

The verifier downloads the actual Release to an operating-system temporary directory, checks the remote asset list and GitHub digests, compares the Manifest and SHA-256 file, tests every ZIP, validates Skill identity and content integrity, rejects unsafe paths, repository/build debris, and credential patterns, and removes the temporary directory. A network failure returns `BLOCKED_NETWORK`, never PASS.

## Pin, upgrade, and avoid conflicts

- Pin stable use to a published release tag (for example, `v0.15.0`); use `main` only for deliberate development testing.
- Before upgrading, record which plugin or individual ZIPs are installed and verify the replacement assets.
- Replace the existing version of the same Skill through the host's supported interface instead of retaining parallel copies.
- Do not install both a plugin and manually copied Codex Skills with the same canonical slugs unless the host documents precedence and you have verified the result.
- Do not rename ZIP internals or canonical slugs. ChatGPT published names use `rd-`, `pt-`, or `sm-`; Codex plugin invocation uses the canonical slug.
- Start a new task after installation or upgrade so discovery does not reuse an older task snapshot.
