**English** | [简体中文](./README.zh-CN.md)

# Repo Doctor

Safe, scoped repairs for AI coding agents in existing repositories and dirty worktrees. Zero runtime dependencies, Node.js 18+, works offline across Codex, Claude Code, Cursor, Qwen, Kimi, and ChatGPT.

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

The recommended install adds the 7 core repair and review Skills (`debug-and-fix`, `scan-and-fix`, `review-and-harden`, `bug-root-cause-analysis`, `change-impact-analysis`, `safe-fix-implementation`, `safe-code-review`).

If you already use the external Skills CLI, install an entry directly:

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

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

See [Problem → Skill](docs/guides/problem-to-skill.md) and the [Full Skill Catalog](docs/SKILL_CATALOG.md) for all 39 Skills (including `--preset full` specialist reviews and productivity Skills).

## Project Hooks, Change Guard & Receipts

Run this before the first write in the candidate worktree (use `--host codex`, `--host claude`, or `--host cursor`):

```bash
# Install Hook + capture Change Guard baseline for approved scope
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts

# Or create an isolated Git worktree and install Hooks in one step
npx repo-doctor-skills workflow isolate --host codex --id scoped-fix --scope src/parser.ts

# Record a real verification command exit status
npx repo-doctor-skills workflow verify --id scoped-fix -- npm test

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

```bash
# Track a dirty worktree without touching Git index or files
npx repo-doctor-skills change begin --id scoped-fix --scope src/parser.ts
npx repo-doctor-skills change check --id scoped-fix --json
npx repo-doctor-skills change status --id scoped-fix

# Export a sanitized PR Verification Receipt (Markdown or JSON)
npx repo-doctor-skills receipt export --id scoped-fix
npx repo-doctor-skills receipt export --id scoped-fix --format json --out receipt.json
```

Receipts omit file bodies, environment values, and credential-like metadata, and `--out` refuses to overwrite existing files.

## Offline Skill Linter

Lint any standalone `SKILL.md` file or directory offline for frontmatter schema issues, token budgets, trigger/routing overlaps, and unbounded effect warnings:

```bash
# Scan current directory or specific Skill paths
npx repo-doctor-skills skills lint ./skills

# Strict mode for CI (fail on warnings as well as errors) with JSON output
npx repo-doctor-skills skills lint ./skills --strict --json
```

Exit codes: `0` clean (or warnings only without `--strict`), `1` errors (or warnings under `--strict`), `2` command failure.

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
      - uses: dss-time/repo-doctor-skills@v0.13.0
        with:
          mode: skills-lint   # skills-lint | change-check | receipt-export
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
  buildVerificationReceipt,
  renderVerificationReceipt,
  lintSkills,
  isSafeReadOnlyShellCommand,
  startMcpServer,
} from "repo-doctor-skills";

const lint = lintSkills(["./skills"], process.cwd());
const guard = runChangeGuard(process.cwd(), "check", { id: "scoped-fix" });
const receipt = await buildVerificationReceipt(process.cwd(), "scoped-fix");
const markdown = renderVerificationReceipt(receipt, "markdown");
const safe = isSafeReadOnlyShellCommand("git diff --stat", process.cwd());
```

## Full Catalog, Uninstall & Languages

Install all 39 active Skills (32 Repo Doctor engineering Skills + 5 Productivity Toolkit Skills + 2 Skill Maintainer Skills):

```bash
npx repo-doctor-skills install --preset full
```

Install the Codex engineering plugin separately:

```bash
codex plugin marketplace add dss-time/repo-doctor-skills
codex plugin add repo-doctor@repo-doctor-marketplace
```

Manage existing installations safely:

```bash
# Inspect installed Skills for drift, duplicates, or retired legacy slugs
npx repo-doctor-skills installations check

# Remove retired or renamed legacy Repo Doctor Skills during install (never touches third-party Skills)
npx repo-doctor-skills install --prune

# Uninstall specific or all Repo Doctor Skills
npx repo-doctor-skills uninstall --skill debug-and-fix
npx repo-doctor-skills uninstall --all
```

English is the only maintained Skill source. Default `npx repo-doctor-skills install` already includes Chinese trigger summaries and instructions to reply in the user's language, so no language flag is required. `--language zh-CN` installs identical files offline and only switches installer confirmation messages and installation metadata (retained for compatibility):

```bash
npx repo-doctor-skills install --language zh-CN
```

Installation never calls translation services. Optional maintainer-only translation uses a reviewed local dictionary: `node tools/translate-skills.mjs STAGING_DIRECTORY DICTIONARY.json`.

For a local source checkout, replace `npx repo-doctor-skills` with `node bin/repo-doctor-skills.mjs`.

## CLI Quick Reference

| Command | Description |
| --- | --- |
| `repo-doctor-skills install [options]` | Install Recommended (7) or Full (39) Skills offline (`--preset`, `--skill`, `--agent`, `--target-dir`, `--prune`). |
| `repo-doctor-skills uninstall (--skill SLUG \| --all)` | Cleanly remove installed Repo Doctor Skills without touching third-party Skills. |
| `repo-doctor-skills installations check` | Audit installed Skills for local drift, duplicates, or retired slugs. |
| `repo-doctor-skills workflow isolate \| verify` | Create an isolated Git worktree with Hooks, or record a verified command exit status. |
| `repo-doctor-skills hooks install \| update \| uninstall` | Manage Codex / Claude Code / Cursor safety Hooks and shell policies. |
| `repo-doctor-skills change begin \| check \| status` | Capture and inspect Git Change Guard baselines without modifying repository files. |
| `repo-doctor-skills receipt export` | Export a sanitized PR Verification Receipt in Markdown or JSON. |
| `repo-doctor-skills skills lint [PATH ...] [--strict] [--json]` | Lint `SKILL.md` files offline for schema, budgets, overlaps, and boundary warnings. |
| `repo-doctor-skills mcp` | Start the zero-dependency stdio MCP Server. |
| `repo-doctor-skills project / task ...` | Manage local project profiles and resumable task checkpoints under `.repo-doctor/`. |

## Documentation

[User manual](docs/USER_MANUAL.md) · [Quick start](docs/QUICK_START.md) · [Skill catalog](docs/SKILL_CATALOG.md) · [Advanced usage](docs/ADVANCED_USAGE.md) · [Workflow cookbook](docs/WORKFLOW_COOKBOOK.md) · [Choose by problem](docs/guides/problem-to-skill.md) · [Security model](docs/SECURITY_MODEL.md) · [Release notes](docs/RELEASE_NOTES_0.13.0.md) · [Contribute](CONTRIBUTING.md)
