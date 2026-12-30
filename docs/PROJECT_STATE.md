# Project setup, task checkpoints and installation diagnosis

[简体中文](PROJECT_STATE.zh-CN.md)

These commands are built into the `repo-doctor-skills` CLI and can also run from a source checkout via `node bin/repo-doctor-skills.mjs`. The Skills remain usable individually; setup is optional. Project, task, and installation commands print concise summaries by default (pass `--json` for machine-readable JSON). A successful command exit means the state operation completed, while the returned status describes whether evidence is current, stale, or unverified.

## Discover conventions for a target file

```sh
node bin/repo-doctor-skills.mjs project conventions --root . --path src/install.mjs --json
```

No initialization is required. Omit `--path` for a root overview. A repository-relative filename selects ancestor guidance and tooling files, nearest package metadata, known directories and validation script names. Discovery never imports configuration, executes scripts or stores source text or personal preferences.

Each run samples up to eight same-extension peers in the target directory, up to 64 KiB each. Each hint needs two observations. Disagreement yields `mixed`. Follow applicable configuration and the target file first. Standalone Skills can inspect analogous code and tests directly when the CLI is unavailable.

`project init --apply` and `project refresh --revision N --apply` record fingerprints for common root configuration files. Older snapshots remain readable. A check showing `conventions_tracked: false` needs an explicit refresh for that coverage. Nested project guidance and peer samples are discovered live.

## Project setup and reuse

```sh
node bin/repo-doctor-skills.mjs project init --root .
node bin/repo-doctor-skills.mjs project init --root . --apply
node bin/repo-doctor-skills.mjs project check --root .
```

The first command previews without writing. `--apply` writes `.repo-doctor/project.json` and a local `.repo-doctor/.gitignore` that ignores state by default. Existing user ignore rules and existing project configuration are preserved. JSON files are created with private permissions where supported by the OS.

The profile stores package script references, existing document pointers and fingerprints of relevant manifests, lockfiles and repository instructions. It does not copy script bodies, environment variables or credentials. Non-Node manifests such as CMake, Make, Cargo, Go and Python are fingerprinted without inventing execution commands. `environment_safety` stays `unverified`; a matching fingerprint does not establish safe command execution.

When a source changes, `project check` returns `STALE` and relative changed paths. Inspect the current definitions before explicitly refreshing the profile. Use the actual revision from the preceding output:

```sh
node bin/repo-doctor-skills.mjs project refresh --root . --revision 1
node bin/repo-doctor-skills.mjs project refresh --root . --revision 1 --apply
```

Refresh previews by default and checks the revision again under a lock before writing. Filesystem roots, escaping paths and symlinks inside managed state are rejected. The project binding is tied to the resolved root; copied or moved state requires an explicit new setup/migration. No stored field grants host authority.

## Durable tasks and safe continuation

```sh
node bin/repo-doctor-skills.mjs task create --root . --id export-fix --goal "Fix the approved export behavior" --acceptance export-correct --skill safe-fix-implementation
node bin/repo-doctor-skills.mjs task list --root .
node bin/repo-doctor-skills.mjs task resume --root . --id export-fix
```

A registered workflow may be selected with `--workflow bug-repair` instead of `--skill`. Each task lives in `.repo-doctor/tasks/<id>.json`. IDs use lowercase letters, digits and hyphens. Creating or listing a task does not execute it.

A host can save a real Task Context v2 after an authorized stage. Supply the raw `context` object as a JSON file and the current saved revision:

```sh
node bin/repo-doctor-skills.mjs task save --root . --id export-fix --input checkpoint.json --revision 1
```

Saving validates identity, context structure, registry compatibility and revision, preserves history, and records dependency fingerprints from scope files and evidence. Incomplete dependency coverage remains unknown. Existing records survive rejected updates and failed atomic writes. Concurrent cooperating writers use a project lock; revision checks also reject stale updates.

`task resume` reuses the existing coordination core. Running stages become interrupted, old next-action suggestions are cleared and host authorization/trusted evidence are never restored. It returns `requires_host_revalidation: true`, with `UNKNOWN` or `STALE`; it does not certify completion. Changed registry definitions return migration information with no restored context. The host must recheck actual effects before retrying an interrupted operation, and verify live user authorization and receipts before continuing. The CLI supplies discovery and validated checkpoints, not an automatic session wakeup.

## Change Guard

The implementation, safe fix, safe test, and documentation Skills bundle the Change Guard runtime entry point. A material risk and permission to record local state call for a baseline before the first relevant edit. Later phases can reuse it while the task ID, worktree and scope still match. Refresh the final check after further writes. If the runtime or a trustworthy baseline is unavailable, record the unknown and continue with manual Git diff review and focused tests. The CLI also supports explicit diagnostics.

Node.js 18+ and Git are required. Run with `npx repo-doctor-skills` (or from a source checkout via `node bin/repo-doctor-skills.mjs`) with `--root` pointing to the worktree root:

```sh
node bin/repo-doctor-skills.mjs change begin --root ../example --id export-fix --scope src/export --scope tests/export
node bin/repo-doctor-skills.mjs change verify --root ../example --id export-fix --json -- node --test tests/export/example.test.mjs
node bin/repo-doctor-skills.mjs change check --root ../example --id export-fix --json
node bin/repo-doctor-skills.mjs change status --root ../example --id export-fix
```

The bundled entry accepts the same `verify` arguments. Run the reviewed test once, replacing the example command. Verification records the exit code and worktree fingerprint. Changes during testing return `workspace_changed`. Later edits cause `check` to report `verification.status=stale`. Failed or stale verification returns a nonzero exit code. A scope check alone provides no test result.

`begin` creates a private baseline in the target worktree's `.repo-doctor/changes/`. Each ID is immutable and local to the resolved worktree. The state uses the existing permission, path, atomic write and locking helpers. Guard-managed state must be Git-ignored. `check` compares the working tree and index to the saved observation. `status` summarizes the saved baseline without inspecting the current Git status. Project initialization and task checkpoints are optional. A checkpoint and a Change Guard baseline can share an ID for reference, with independent lifecycles.

Scope accepts slash-separated repository-relative file and directory prefixes. Include both endpoints of a planned rename. With no scope, the report marks scope coverage unknown. The baseline keeps confirmed filesystem aliases for scope and protected paths. If one declared path traverses a symlink, that path is marked unknown while other observations remain available. Optional protected paths can be set in an existing `.repo-doctor/project.json` by adding the following top-level field:

```json
"change_guard": { "schema_version": 1, "protected_paths": ["infra/production", "config/access.json"] }
```

Normal project refresh preserves this policy. If it changes during the task, the report marks policy drift and checks the union of the saved and current protected paths. Scope and protection are report inputs. Live authorization comes from the user and host.

`--json` emits schema version 1 with operation status, structured findings, Git staging transitions, paths, and coverage limits. Each observed change has `origin: "unknown"`. Classification is:

- `info` for an observed change.
- `warning` for a touched preexisting change, dependency or sensitive configuration change, or an unmerged path.
- `violation` for a change outside declared scope or within protected paths.
- `unknown` for insufficient coverage, including missing scope, a changed HEAD or branch, or a path that could not be fingerprinted.

Exit 0 means the command produced a report, including violations, unavailable Git information and missing baselines. Exit 1 indicates an invalid request or unusable local state. With `--json`, command errors are structured on stderr. Review actual diffs for flagged files. Change Guard leaves the project files and index in place.

A snapshot records HEAD, branch, Git-visible dirty paths, selected Git metadata and bounded fingerprints. It stores no source bodies, environment variables or contents or fingerprints for paths recognized as sensitive. Coverage is limited to Git-visible changes, Git's file-mode and rename detection, and what is stable across two observations. Ignore rules, assume-unchanged or skip-worktree flags, submodule internal edits, executable modes Git cannot see, and changes overwritten between observations may hide work. An unstaged rename that Git reports as a deletion and an addition retains those two records. Disabled external Git filters can affect Git's view and are reported as unknown. Fingerprinting skips large files, unsafe paths and special files. Non-Git projects and unstable observations return unknown. Check target contents before each edit and continue using the host's existing conflict checks.

## Installation origin and upgrade diagnosis

The bundled installer now records selected installed Skills in a sibling receipt file such as `.repo-doctor-skills.json` beside a target named `skills`. The target itself still contains only Skill directories. Receipts record source, package version, language and content fingerprints, while preserving unselected entries. The installer updates, prunes or removes only recorded Skills with matching content digests. An unmanaged name collision stops the batch, even for identical files. Local edits are preserved by default. To replace a modified managed Skill, use `install --skill <slug> --force`. The installer prints the backup location beside the installation directory. Prune and uninstall skip modified, unmanaged and unverifiable directories. A receipt commit failure triggers a batch rollback.

```sh
node bin/repo-doctor-skills.mjs installations check --target-dir .agents/skills
```

Repeat `--target-dir` to inspect several explicitly chosen locations. Without it, diagnosis checks the conventional project/user `.agents/skills` and `.codex/skills` locations, with no writes or network access. For plugin caches or custom layouts, supply the actual Skill directory explicitly. It reports:

- Tracked current, locally modified or missing installations.
- Unknown origins for files without a valid receipt, including third-party installer copies.
- Duplicate slugs across inspected locations and same/different/unverified content.
- Migration hints for the two merged names and six removed office Skills.
- Invalid receipts, unsafe links and unverified content without trusting ownership claims.

Receipts are local records, not cryptographic provenance. Diagnosis never deletes, adopts or overwrites unknown installations. Review customization and installation method before acting on a migration hint. External installers and plugin updaters do not automatically write this CLI's receipts.

## Failures and validation

Busy locks are reported, never automatically deleted. After interruption, inspect the original process and state before manually removing an abandoned lock. Filesystem writes use temporary regular files and atomic rename, plus cooperating-process locks and revisions; external tools that ignore those locks still require host conflict checks.

Run `npm run test:state` for state/CLI regressions and `npm run test:ux` for installer rollback. The packed CLI test covers the same public entry points with self-contained runtime data. No command runs stored validation scripts, installs project dependencies, migrates data or accesses production.
