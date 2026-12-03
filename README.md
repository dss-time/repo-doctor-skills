**English** | [简体中文](./README.zh-CN.md)

# Repo Doctor

Safe, scoped repairs for AI coding agents in existing repositories and dirty worktrees.

| Before | After |
| --- | --- |
| The agent edits in your dirty worktree and can overwrite an unfinished change. | It scans read-only, locks approved paths, and fixes in a separate Git worktree. |
| You get a summary saying the fix works. | A separate verification stage runs a relevant check. Change Guard and the Stop Hook produce a PR receipt from observed evidence. |

## Recommended

```bash
npx repo-doctor-skills install
```

Start `$debug-and-fix` with one request after installing the Skills.

```text
$debug-and-fix Diagnose this error, fix the confirmed cause, and run the smallest regression check.
```

The recommended install also includes the supporting repair and review Skills.

If you already use the external Skills CLI, install the English entry directly.

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

## Run a guarded repair

**Scan → Scope Gate → Isolated Fix → Independent Verify.**

- `scan-and-fix` ranks observed repository issues and repairs one selected issue.
- `debug-and-fix` traces a concrete failure and verifies the fix with a regression check.
- `review-and-harden` reviews a diff, fixes confirmed findings, and records the evidence.

The workflow keeps the original worktree read-only. It asks before capturing an approved exact file that overlaps preexisting work. Once the scope is approved, the Fixer works in an isolated checkout. Native subagents can run disjoint modules in separate worktrees. Hosts without subagents use sequential stages and a distinct verification pass. Commands come from the target repository's conventions, manifests, and CI. [Workflow safeguards](packs/engineering/repo-doctor/references/guarded-workflow.en.md)

## Install project Hooks

Run this before the first write in the candidate worktree. Example for Codex, using a concrete scope from your project.

```bash
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts
```

Use `claude` or `cursor` for those hosts. The installer merges local Hook settings and captures the scope baseline. Reload the candidate workspace and approve the Hook through the host's native trust controls. To create the worktree and install Hooks together, use `workflow isolate --host codex` with the task ID and paths. Use `hooks update --host codex --id scoped-fix (--verify-command COMMAND | --clear-verify-command)` to adjust the allowed verification command, and `hooks uninstall --host codex [--id scoped-fix]` to cleanly remove Repo Doctor handlers and state while preserving other host settings and PR receipts.

The Hook blocks out-of-scope structured edits, protected paths, and edits to preexisting dirty files. By default (`--shell-policy strict`), it permits a terminal check only when the exact command was reviewed and configured with `--verify-command`. Use `--shell-policy verify-and-readonly` to also allow safe, single-command read-only inspection (`git status/diff/log/show/grep`, `rg`, `ls`, `cat`, `head`, `tail`, `wc`, read-only `repo-doctor-skills` checks) without shell chaining or redirection, or `--shell-policy advisory` to rely on PostToolUse Change Guard checks while keeping structured writes gated. Use `workflow verify --id scoped-fix -- EXECUTABLE ARG...` to record a real exit status. The Stop Hook writes the PR receipt under `.repo-doctor/hooks/`. The receipt records the active shell policy, coverage limits, and flags stale verification.

Hook installation uses Git and Node.js 18+. Windows invokes Node directly; POSIX uses Bash with an optional Git-only fallback. Without Node, the installed launcher can compare Git-visible paths against the pinned HEAD. It reports incomplete coverage and denies new writes. Hooks cover supported host events. Run the Fixer with the host sandbox restricted to its isolated workspace.

For this source checkout, use `node bin/repo-doctor-skills.mjs` in place of `npx repo-doctor-skills`. Local changes become available to npm users after publication.

## Full

For the complete catalog, including optional Productivity and Skill Maintainer Skills:

```bash
npx repo-doctor-skills install --preset full
```

The Codex engineering plugin is separate from those optional plugins.

```bash
codex plugin marketplace add dss-time/repo-doctor-skills
codex plugin add repo-doctor@repo-doctor-marketplace
```

English is the only maintained Skill source. Default `npx repo-doctor-skills install` already includes Chinese trigger summaries and instructions to reply in the user's language, so no language flag is required. `--language zh-CN` installs identical files offline and only switches installer confirmation messages and installation metadata (retained for compatibility).

```bash
npx repo-doctor-skills install --language zh-CN
```

Add `--prune` during installation to remove retired or renamed legacy Repo Doctor Skills without touching third-party Skills, or run `npx repo-doctor-skills uninstall (--skill SLUG | --all)` to uninstall.

Installation never calls translation services. Optional maintainer-only translation uses a reviewed local dictionary: `node tools/translate-skills.mjs STAGING_DIRECTORY DICTIONARY.json`.

[User manual](docs/USER_MANUAL.md) · [Skill catalog](docs/SKILL_CATALOG.md) · [Advanced usage](docs/ADVANCED_USAGE.md) · [Choose by problem](docs/guides/problem-to-skill.md) · [Contribute](CONTRIBUTING.md)
