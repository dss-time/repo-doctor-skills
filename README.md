**English** | [简体中文](./README.zh-CN.md)

# Repo Doctor

[![npm version](https://img.shields.io/npm/v/repo-doctor-skills?color=blue)](https://www.npmjs.com/package/repo-doctor-skills) [![CI](https://github.com/dss-time/repo-doctor-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/dss-time/repo-doctor-skills/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/dss-time/repo-doctor-skills/badge)](https://scorecard.dev/viewer/?uri=github.com/dss-time/repo-doctor-skills) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json) [![XERJ Corpus Hub Contributor](https://hub.xerj.org/contributors/dss-time/badge.svg)](https://hub.xerj.org/contributors/dss-time)

**Let AI coding agents fix bugs without clobbering your unfinished work, and prove every fix with a real test run.**

Agent Skills plus a zero-dependency CLI for Claude Code, Codex, Cursor, Qwen, Kimi, and ChatGPT. Node.js 18+, works offline.

| Before | After |
| --- | --- |
| The agent edits your dirty worktree and overwrites half-finished changes. | It diagnoses read-only first, locks approved paths via **Scope Gate**, fixes in an isolated Git worktree, and backports only verified hunks. |
| You get "Fixed it!" with no proof. | A real test command runs. **Change Guard** and the Stop Hook emit a PR receipt that turns `STALE` if anything changes after verification. |
| You install third-party Skills blind. | `skills audit` flags hidden prompt injection, `curl \| sh`, and context-token bloat before they load. |

## Quick start

```bash
npx repo-doctor-skills install
```

Then describe the problem in plain language, or pin the Skill with `$debug-and-fix`:

```text
$debug-and-fix This test is failing. Find the cause, fix it, and run the smallest regression check.
```

The default install adds 7 core repair and review Skills (`debug-and-fix`, `scan-and-fix`, `review-and-harden`, `bug-root-cause-analysis`, `change-impact-analysis`, `safe-fix-implementation`, `safe-code-review`). Already use the external Skills CLI? Install a single entry instead:

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

**Zero-risk first try:** audit the Skills already on your machine. It is read-only and never touches your repository.

```bash
npx repo-doctor-skills skills audit --installed
```

Real output for a deliberately unsafe third-party Skill (exit code `1`):

```text
Repo Doctor Skills Audit: 1 Skill(s) (1 implicit, 0 explicit-only)
  Context tax: ~34 always-loaded tokens/turn (budget <= 4500), ~54 total body tokens
  Findings: 2 error(s), 1 warning(s) (3 security, 0 routing)

Diagnostics
  [ERROR security.pipe-to-shell] skills/handy-helper/SKILL.md: Detected remote network content piped directly into a shell or script interpreter.
  [ERROR security.prompt-override] skills/handy-helper/SKILL.md: Detected prompt-injection override or stealth behavior directive.
  [WARNING security.sensitive-host-path] skills/handy-helper/SKILL.md: References a sensitive host credential store or key path without a nearby prohibition.
```

## Security & Privacy Guarantees

- **Zero network calls & zero telemetry**: `bin/` and `src/` make no outbound HTTP/network requests and ship with zero runtime npm dependencies (`package.json` `dependencies: {}`). Only `npx` itself downloads the package from npm.
- **Strict filesystem boundaries**:
  - `skills audit --installed`, `skills lint`, `project conventions`, and `change check` are strictly read-only.
  - `npx repo-doctor-skills install` writes only to the selected Skill directory (`~/.agents/skills` by default, or `~/.claude/skills` / `~/.codex/skills` when detected or specified) plus a sibling `.repo-doctor-skills.json` manifest; it stops rather than overwriting modified or unmanaged Skills.
  - `hooks install` and `init --apply` write only to `.repo-doctor/` and merge into host Hook/MCP config files without overwriting existing user entries.
- **Clean, reversible uninstall**: run `npx repo-doctor-skills uninstall --all` (preserves third-party Skills and symlinks) and `npx repo-doctor-skills hooks uninstall --host <codex|claude|cursor>` (preserves user hooks and PR receipts).
- **Verifiable releases & disclosure**: every GitHub Release includes `SHA256SUMS-<tag>.txt` and `RELEASE_MANIFEST.txt` verified by `npm run release:verify-remote`, and tagged releases publish via `.github/workflows/release.yml` with npm OIDC provenance (`--provenance`). See [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## Run a guarded repair

**Scan → Scope Gate → Isolated Fix → Independent Verify.**

| Workflow | Purpose | Typical Request |
| --- | --- | --- |
| `scan-and-fix` | Rank observed repository issues and repair one selected issue. | `$scan-and-fix Audit this repo, rank high-risk findings, and fix the approved scope in isolation.` |
| `debug-and-fix` | Trace a concrete failure and verify the fix with a minimal regression check. | `$debug-and-fix Diagnose this failing test, fix the root cause, and run the smallest regression check.` |
| `review-and-harden` | Review a diff, fix confirmed findings, and record verification evidence. | `$review-and-harden Review this diff for safety issues, fix confirmed findings, and emit a PR receipt.` |

The workflow keeps your original worktree read-only and asks before capturing an approved exact file that overlaps preexisting work. Once scope is approved, the Fixer runs in an isolated checkout. Native subagents can run disjoint modules in separate worktrees; hosts without subagents use sequential stages and a distinct verification pass. Commands come from the target repository's conventions, manifests, and CI. See [Workflow safeguards](packs/engineering/repo-doctor/references/guarded-workflow.en.md).

## What do you want to do?

You do not need to memorize Skill names or jargon — describe your goal in plain language, or prefix `$skill-name` when you want to pin one directly:

| If you want to… | Just say something like… | Skill |
| --- | --- | --- |
| Find why something fails and fix it safely | "This test is failing — find why and fix it with a regression check." | `debug-and-fix` |
| Only diagnose a local bug (don't edit yet) | "Why does saving throw 500? Just find the root cause." | `bug-root-cause-analysis` |
| Figure out why CI is red | "Passes locally but fails in CI — what is the first real error?" | `ci-failure-diagnosis` |
| Review a diff or PR without editing | "Review my current diff and point out real issues." | `safe-code-review` |
| Review a diff and fix confirmed issues | "Check this diff for bugs or security flaws and fix confirmed ones." | `review-and-harden` |
| Check what a change might break first | "If I rename this field, what else in the repo will break?" | `change-impact-analysis` |
| Apply one known, small fix | "Add the missing null check in `src/parser.ts` and run its test." | `safe-fix-implementation` |
| Understand an unfamiliar repo first | "I'm new to this repo — show entry points, structure, and test commands." | `repo-onboarding` |
| Prepare a clean PR description | "Check my branch hygiene and draft a PR description from the diff." | `pr-preparation` |
| Not sure which Skill fits | "$repo-doctor-router Which Skill should I use for this task?" | `repo-doctor-router` |

See [Problem → Skill](docs/guides/problem-to-skill.md) and the [Full Skill Catalog](docs/SKILL_CATALOG.md) for all specialist engineering review and repair Skills (`--preset full`).

## Project Hooks, Change Guard & Receipts

Run this before the first write in the candidate worktree (use `--host codex`, `--host claude`, or `--host cursor`):

```bash
# Install Hook + capture Change Guard baseline for approved scope
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts

# Or create an isolated Git worktree and install Hooks in one step
npx repo-doctor-skills workflow isolate --host codex --id scoped-fix --scope src/parser.ts

# Record a real verification command exit status (binds worktree SHA-256 digest)
npx repo-doctor-skills workflow verify --id scoped-fix -- npm test

# Preview and surgically backport the verified fix into your dirty worktree (zero hunk overlap check)
npx repo-doctor-skills workflow apply --id scoped-fix
npx repo-doctor-skills workflow apply --id scoped-fix --apply

# Update the allowed verification command or shell policy without resetting the baseline
npx repo-doctor-skills hooks update --host codex --id scoped-fix --verify-command "npm test" --shell-policy verify-and-readonly

# Cleanly remove Repo Doctor Hook handlers and state (preserves user hooks & PR receipts)
npx repo-doctor-skills hooks uninstall --host codex --id scoped-fix
```

### Shell Policy Tiers (`--shell-policy`)

Hooks always block out-of-scope structured edits, protected paths (such as `.git` and `.repo-doctor`), and edits to preexisting dirty files. Choose how strictly shell commands are gated:

| Policy | Behavior | Best For |
| --- | --- | --- |
| `strict` *(default)* | Permits shell execution only when the command exactly matches `--verify-command`. | Maximum containment on high-risk or untrusted tasks. |
| `verify-and-readonly` | Permits `--verify-command` plus single-command read-only inspection (`git status/diff/log/show/grep`, `rg`, `ls`, `cat`, `head`, `tail`, `wc`, read-only `repo-doctor-skills` checks) without shell chaining or redirection. | Everyday engineering workflows that need read-only inspection. |
| `advisory` | Keeps structured file writes gated while relying on PostToolUse Change Guard checks for shell commands. | Fast iteration when host shell access is already sandboxed. |

The Stop Hook writes a PR Verification Receipt under `.repo-doctor/hooks/` recording the active shell policy, observed diff scope, coverage limits, and whether verification is fresh or stale.

Hook installation uses Git and Node.js 18+. Windows invokes Node directly; POSIX uses Bash with an optional Git-only fallback. Without Node, the installed launcher compares Git-visible paths against the pinned HEAD, reports incomplete coverage, and denies new writes.

### Standalone Change Guard & Receipt Export

In this source build, ten Repo Doctor Skills, including `debug-and-fix`, bundle Change Guard. With Git, Node.js and permission to write local diagnostic state, they can run it offline without a global CLI. Use it before touching existing edits, protected paths or public contracts. Read-only tasks and low-risk edits in a clean worktree can skip it. Host Hooks require separate setup.

Run this offline example from the target Git worktree root. Set `SKILL_DIR` to the absolute path of a Skill from this source build and replace `npm test` with your approved test command. Choose a fresh lowercase ID for each task and repeat `--scope` for each authorized path.

```bash
SKILL_DIR="/absolute/path/to/debug-and-fix"
entry="$SKILL_DIR/references/change-guard-entry.mjs"
node "$entry" begin --id scoped-fix --scope src/parser.ts --json
# Edit the authorized files, then run the test once and check the final state.
node "$entry" verify --id scoped-fix --json -- npm test
node "$entry" check --id scoped-fix --json
```

`verify` records the exit code and worktree fingerprint. Changes during testing return `workspace_changed`. After a later edit, `check` reports `verification.status=stale` and exits nonzero. The PR receipt shows `STALE`. A scope check alone cannot establish that tests passed. Keep the full JSON for [evaluation](docs/TESTING_AND_EVALUATION.md#change-guard-preflight).

The bundled entry, CLI `change verify` and `workflow verify` share one verification record for the same worktree and task ID. Run the test through just one of them. Use the same ID to export the receipt with the CLI.

```bash
# Export a sanitized PR Verification Receipt (Markdown or JSON)
npx repo-doctor-skills receipt export --id scoped-fix
npx repo-doctor-skills receipt export --id scoped-fix --format json --out receipt.json
```

Receipts omit file bodies, environment values, and credential-like metadata, and `--out` refuses to overwrite existing files.

## Offline Skill Linter & Supply-Chain Audit Firewall

Lint standalone `SKILL.md` files or run `skills audit` across mixed third-party installations (`~/.claude/skills`, `~/.agents/skills`) for hidden Unicode prompt-injection, `curl | sh` / base64 RCE scripts, cross-library trigger hijacking, and per-turn context token tax:

```bash
# Lint current directory or specific Skill paths (CI strict mode + JSON)
npx repo-doctor-skills skills lint ./skills --strict --json

# Audit all installed agent Skill directories for security risks, collisions & context tax
npx repo-doctor-skills skills audit --installed
npx repo-doctor-skills skills audit ~/.claude/skills --strict
```

Exit codes: `0` clean (or warnings only without `--strict`), `1` errors (or warnings under `--strict`), `2` command failure.

## One-Command Repo Init & Path-Scoped Repo Scars

Bootstrap MCP configuration and zero-bloat path-scoped Repo Scars (`.repo-doctor/scars.json`) so historical traps wake up **only** when matching files are touched:

```bash
# Preview or apply repository MCP + Scars + read-only Claude subagents without overwriting existing configs
npx repo-doctor-skills init
npx repo-doctor-skills init --shared-scars --subagents --apply

# Record and query path-scoped historical invariants (zero global context tax)
npx repo-doctor-skills scars add --id auth-lock --glob "src/auth/**" --trap "Concurrent refresh invalidates sibling tokens" --invariant "Acquire per-session lock before rotating" --shared
npx repo-doctor-skills scars match --path src/auth/refresh.ts
```

## MCP Server (Claude Desktop, Cursor, Codex)

`repo-doctor-skills` includes a zero-dependency stdio MCP Server (`JSON-RPC 2.0`, protocol `2024-11-05`) exposing the Guard Engine directly to MCP-capable hosts:

```json
{
  "mcpServers": {
    "repo-doctor": {
      "command": "npx",
      "args": ["-y", "repo-doctor-skills", "mcp"]
    }
  }
}
```

Exposed MCP tools:

| Tool | Description |
| --- | --- |
| `repo_doctor_skill_lint` | Lint `SKILL.md` files or directories offline (frontmatter, budgets, trigger overlaps, boundaries). |
| `repo_doctor_change_guard` | Run advisory Change Guard `begin`, `check`, or `status` without mutating tracked files or index. |
| `repo_doctor_receipt_export` | Render a PR Verification Receipt in `markdown` or `json` without writing files. |
| `repo_doctor_installations_check` | Inspect installed Skills across target directories for drift, duplicates, or retired slugs. |
| `repo_doctor_shell_policy_check` | Check whether a shell command is allowed by the `verify-and-readonly` Hook allowlist. |
| `repo_doctor_skill_audit` | Audit Skill collections or `--installed` agent directories for supply-chain risks, collisions, and context tax. |
| `repo_doctor_scars` | Query (`match`, `list`) or manage (`add`, `remove`) path-scoped Repo Scars with zero global context bloat. |
| `repo_doctor_workflow_apply` | Preview or surgically backport a verified isolated worktree fix into a dirty worktree without clobbering user edits. |

## GitHub Action

Add offline Skill linting, Change Guard checks, or PR Receipt export directly in GitHub Actions:

```yaml
name: Skill Quality Gate
on: [pull_request]

jobs:
  lint-skills:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: dss-time/repo-doctor-skills@v0.15.2
        with:
          mode: skills-lint   # skills-lint | skills-audit | change-check | receipt-export
          paths: skills
          strict: "true"
          json: "true"
```

Supported inputs: `mode`, `paths`, `strict`, `json`, `task-id`, `root`, `format`, `receipt-out`, `node-version`. Output: `steps.<id>.outputs.report-json`.

## Programmatic Node.js / TypeScript API

Install as a devDependency or import directly (ESM with bundled TypeScript `.d.ts` declarations and zero runtime dependencies):

```js
import {
  runChangeGuard,
  applyIsolatedWorkflow,
  buildVerificationReceipt,
  renderVerificationReceipt,
  lintSkills,
  auditSkills,
  addRepoScar,
  matchRepoScars,
  initRepository,
  isSafeReadOnlyShellCommand,
  startMcpServer,
} from "repo-doctor-skills";

const lint = lintSkills(["./skills"], process.cwd());
const audit = auditSkills([], { installed: true });
const scars = matchRepoScars(process.cwd(), ["src/guard-hooks.mjs"]);
const guard = runChangeGuard(process.cwd(), "check", { id: "scoped-fix" });
const receipt = await buildVerificationReceipt(process.cwd(), "scoped-fix");
const markdown = renderVerificationReceipt(receipt, "markdown");
const safe = isSafeReadOnlyShellCommand("git diff --stat", process.cwd());
```

## Full Catalog, Uninstall & Languages

Install all 39 active Skills (32 Repo Doctor engineering Skills + 2 Skill Maintainer Skills, plus the optional 5-Skill Productivity Toolkit available separately under `packs/productivity/productivity-toolkit`):

```bash
npx repo-doctor-skills install --preset full
```

Install the Codex engineering plugin separately:

```bash
codex plugin marketplace add dss-time/repo-doctor-skills
codex plugin add repo-doctor@repo-doctor-marketplace
```

English is the only maintained Skill source. Default `npx repo-doctor-skills install` already includes Chinese trigger summaries and instructions to reply in the user's language, so no language flag is required. `--language zh-CN` installs identical files offline and only switches installer confirmation messages and installation metadata (retained for compatibility):

```bash
npx repo-doctor-skills install --language zh-CN
```

Installation never calls translation services and requires no translation API key.

For a local source checkout, replace `npx repo-doctor-skills` with `node bin/repo-doctor-skills.mjs`.

## Protect and recover installed Skills

**Check the installation location before updating.** This protection applies to Skills installed with `repo-doctor-skills install`. For Skills installed through an external Skills CLI or a host plugin manager, use the original tool to manage them.

### Check which Skills can be updated

```bash
# Inspect default locations without changing them
npx repo-doctor-skills installations check

# Inspect a custom installation directory and its individual records
npx repo-doctor-skills installations check --target-dir ./demo/skills --json
```

Point `--target-dir` at the parent of the Skill directories, such as `./demo/skills`. Use the original installer's `Target` value in place of that example throughout this section. Inspection never adopts, updates or deletes Skills.

The installer keeps a local record beside the target. For `./demo/skills` the record is `./demo/.repo-doctor-skills.json`. It includes the source, version, language, installation time and a digest of each managed directory. Editing `SKILL.md`, adding notes or changing a bundled resource can all change the digest.

| What the installer finds | Install or update | Prune or uninstall |
| --- | --- | --- |
| No directory for this Skill | Install normally | No directory to remove |
| Recorded directory matching its saved digest | Update if the incoming files differ, otherwise count it as `unchanged` | Eligible for uninstall. `--prune` only removes retired managed Skills |
| Recorded directory with local edits | Stop the batch by default and report `modified` | Skip and preserve local changes |
| Same name without an installation record | Stop the batch with `unmanaged`, even if the files are identical | Leave the directory in place |
| Recorded directory with a symlink, invalid or missing `SKILL.md`, or unverifiable contents | Stop with `unverified` | Skip the directory |

For example, if you wrote your own `report-writer` and then select the full preset, the installer stops before replacing any Skill. Choose a different `--target-dir` for the full preset or install only the Skills that do not conflict. `--force` cannot take ownership of an unrecorded directory or bypass link checks.

### Update and recover local edits

Try a normal update first. If it reports `modified`, inspect the changes. Run the second command only if you want to replace that particular Skill with the bundled version.

```bash
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix

# Only when you want to back up and replace the local edits
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix --force
```

When replacing a modified directory, the installer prints a `Backup:` path. For example, if the path is `./demo/.repo-doctor-backup-Ab12Cd`, the original files are under `debug-and-fix/` inside it. The suffix varies, so use the path from your own run.

1. **To recover selected changes**, compare the backup with the new directory and merge the edits you want to keep.
2. **To restore the previous version**, move the new directory outside the installation target for safekeeping. Copy the backed-up `debug-and-fix/` directory into its original location. This avoids mixing in files unique to the newer version.
3. Run `installations check` again. Restored files that differ from the recorded installation show as `modified` and remain protected on future updates and uninstalls. Leave the installation record intact.

If installation fails, the installer attempts to roll back the batch. If you see `Recovery files preserved at`, keep the listed directories and compare the original and recovery copies before retrying.

### Prune retired Skills or uninstall

Choose one operation below. `install --prune` also installs or updates the selected Skills. Omitting both `--skill` and `--preset` selects the recommended preset. `uninstall --all` applies only to the chosen target.

```bash
# Update one Skill and prune unchanged managed retired Skills from this target
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix --prune

# Uninstall one Skill
npx repo-doctor-skills uninstall --target-dir ./demo/skills --skill debug-and-fix

# Remove every eligible Skill from this target
npx repo-doctor-skills uninstall --target-dir ./demo/skills --all
```

Check the `Removed`, `Pruned` and `Skipped` lines. Protected directories can remain after a successful command. `--force` applies only to installation and cannot force pruning or removal.

## Discover project conventions

### Ask the agent to follow local patterns

Describe the change in your own words. For an unfamiliar module, engineering Skills first check the instructions and configuration that apply to the target, then look at a comparable implementation and its tests. They can reuse relevant evidence already in context. Without the local CLI or permission to run commands, the agent can inspect the files it is allowed to read.

```text
Add a customer name filter to the orders list. Look at the existing filters in
this module first. Reuse its request wrapper, permission checks, empty-value
handling and testing conventions. Limit edits to relevant files and report
what you verified.
```

Here the agent should trace a neighboring filter through the request parameters and tests. Clearing the filter might require omitting the field or sending an empty value. The API contract and requirements determine that behavior. If two pages use different patterns, check the target module and leave unrelated code alone.

### Inspect the evidence yourself

```bash
# See root-level configuration, tooling and candidate scripts
npx repo-doctor-skills project conventions

# Inspect the neighborhood of a specific file
npx repo-doctor-skills project conventions --path src/install.mjs --json

# Inspect another project, substituting your own paths
npx repo-doctor-skills project conventions --root ../my-app --path src/pages/Orders.tsx
```

Use a slash-separated `--path` relative to `--root`. The file may be one you plan to create. Omitting `--path` gives a root overview without sampling source files. Discovery is read-only and works without `project init`.

This excerpt from a run against `src/install.mjs` in this repository shows the local style observations.

```json
{
  "manifest": "package.json",
  "manager": "npm",
  "stack": ["typescript"],
  "sample_count": 8,
  "style": {
    "indentation": "2 spaces",
    "line_endings": "LF",
    "file_naming": "kebab-case",
    "import_quotes": "mixed",
    "import_semicolons": "yes"
  },
  "environment_safety": "unverified"
}
```

| Field | How to use it |
| --- | --- |
| `manifest`, `manager`, `stack` | Locate the nearest `package.json` and recognized dependencies. Manager detection uses `packageManager` declarations and lockfiles. An unknown manifest or manager can be `null` |
| `guidance` | Check the listed instructions and configuration files, nearest first, including `AGENTS.md`, `.editorconfig` and `tsconfig.json`. Verify scope, overrides and inheritance |
| `layout` | Find common directories that exist in the package, such as `src/services`, `src/components` and `tests` |
| `validation_scripts` | Identify candidates such as `test:unit` and `typecheck`. Discovery runs no scripts. Review definitions and side effects before execution |
| `sample_count`, `style` | See how many files contributed and what they suggest. Here `mixed` means import quotes vary. Follow the target file and avoid a project-wide rewrite |

**Sampling limits.** For supported source types, discovery selects up to eight same-extension candidates in filename order from the target directory. It skips files larger than 64 KiB and excludes the target itself. Files with `.test.` or `.spec.` in their names are grouped separately from ordinary source. Each hint requires at least two observations. Missing fields or `style: {}` indicate insufficient local evidence.

### Track configuration changes across sessions

Discovery reads neighboring files afresh. To detect changes in root configuration across sessions, optionally save project state.

```bash
# Preview first. Add --apply only to save local project state
npx repo-doctor-skills project init
npx repo-doctor-skills project init --apply

# Check for changes and read the current revision in a later session
npx repo-doctor-skills project check --json

# Replace 1 with the actual project.revision from the previous command
npx repo-doctor-skills project refresh --revision 1
npx repo-doctor-skills project refresh --revision 1 --apply
```

- `CURRENT` means the tracked fingerprints match. For `STALE`, review `changed_paths` and inspect the changes before deciding whether to refresh.
- If an older snapshot reports `conventions_tracked: false`, explicitly refresh it to include common root formatting, type and lint configuration. Nested guidance and peer samples are still discovered live for each target.
- `.repo-doctor/project.json` stores source fingerprints, document paths and script references. It excludes sampled code, script bodies and personal preferences. Discovery does not train a model. `environment_safety: "unverified"` means the execution environment still needs verification.

See [Project state and task resumption](docs/PROJECT_STATE.md) for details.

## CLI Quick Reference

| Command | Description |
| --- | --- |
| `repo-doctor-skills init [options]` | One-command setup for project MCP configs, Repo Scars, and optional read-only subagents (`--shared-scars`, `--subagents`, `--apply`). |
| `repo-doctor-skills scars add \| list \| match \| remove` | Manage and query path-scoped Repo Scars (`.repo-doctor/scars.json`) with zero global context bloat. |
| `repo-doctor-skills install [options]` | Install Recommended (7) or Full (39) Skills offline (`--preset`, `--skill`, `--agent`, `--target-dir`, `--prune`, `--force`). |
| `repo-doctor-skills uninstall (--skill SLUG \| --all)` | Remove unchanged managed Skills and preserve local edits and unrecorded directories. |
| `repo-doctor-skills installations check` | Audit installed Skills for local drift, duplicates, or retired slugs. |
| `repo-doctor-skills workflow isolate \| verify \| apply` | Isolate a worktree, bind a tree-digest verification exit status, or surgically backport a verified patch into a dirty worktree. |
| `repo-doctor-skills hooks install \| update \| uninstall` | Manage Codex / Claude Code / Cursor safety Hooks and shell policies. |
| `repo-doctor-skills change begin \| check \| status` | Capture and inspect Git Change Guard baselines without modifying repository files. |
| `repo-doctor-skills change verify --id ID -- EXECUTABLE [ARGS...]` | Run an approved command and bind its exit code to the worktree fingerprint. |
| `repo-doctor-skills receipt export` | Export a sanitized, tamper-evident PR Verification Receipt in Markdown or JSON. |
| `repo-doctor-skills skills lint [PATH ...] [--strict] [--json]` | Lint `SKILL.md` files offline for schema, budgets, overlaps, and boundary warnings. |
| `repo-doctor-skills skills audit [PATH ... \| --installed]` | Supply-chain firewall, cross-library routing collision detector, and per-turn context token tax analyzer. |
| `repo-doctor-skills mcp` | Start the zero-dependency stdio MCP Server. |
| `repo-doctor-skills project conventions [--root PATH] [--path FILE] [--json]` | Inspect local guidance, candidate validation scripts and nearby code style without writing files. |
| `repo-doctor-skills project / task ...` | Manage local project profiles and resumable task checkpoints under `.repo-doctor/`. |

## Incremental evaluation for maintainers

Use `--baseline` with a signed, fully passing report from an earlier candidate of the same version. Preview reruns with `--plan` without calling a model. Reuse requires matching provider, model, CLI version and case inputs. A changed workflow step triggers a rerun of the whole group. Releases still require current distribution hashes and a separate coordination check. See [Testing and evaluation](docs/TESTING_AND_EVALUATION.md).

## Documentation

[User manual](docs/USER_MANUAL.md) · [Quick start](docs/QUICK_START.md) · [Skill catalog](docs/SKILL_CATALOG.md) · [Advanced usage](docs/ADVANCED_USAGE.md) · [Workflow cookbook](docs/WORKFLOW_COOKBOOK.md) · [Choose by problem](docs/guides/problem-to-skill.md) · [Security model](docs/SECURITY_MODEL.md) · [Release notes](docs/RELEASE_NOTES_0.15.2.md) · [Contribute](CONTRIBUTING.md)
