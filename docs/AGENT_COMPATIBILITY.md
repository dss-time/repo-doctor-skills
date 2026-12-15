# Agent installation and compatibility

[简体中文](AGENT_COMPATIBILITY.zh-CN.md)

In your project, run `npx skills@latest add dss-time/repo-doctor-skills` and select your agent. Pick one install channel so you have one copy per agent. The command follows the public repository's default branch. For offline preset installation, Hooks, Change Guard, and MCP support, use `npx repo-doctor-skills install`.

## Targeted installation

| Agent | Add to your project | Project directory | Personal directory with `-g` |
| --- | --- | --- | --- |
| OpenAI Codex | `npx skills@latest add dss-time/repo-doctor-skills -a codex` | `.agents/skills` | `~/.agents/skills` |
| Claude Code | `npx skills@latest add dss-time/repo-doctor-skills -a claude-code` | `.claude/skills` | `~/.claude/skills` |
| Cursor | `npx skills@latest add dss-time/repo-doctor-skills -a cursor` | `.agents/skills` | `~/.agents/skills` |
| GitHub Copilot | `npx skills@latest add dss-time/repo-doctor-skills -a github-copilot` | `.agents/skills` | `~/.agents/skills` |
| Gemini CLI | `npx skills@latest add dss-time/repo-doctor-skills -a gemini-cli` | `.agents/skills` | `~/.agents/skills` |
| OpenCode | `npx skills@latest add dss-time/repo-doctor-skills -a opencode` | `.agents/skills` | `~/.agents/skills` |

These paths were observed with Vercel Skills CLI on macOS and a fresh home directory. Repo Doctor's own CLI and bundled Change Guard runtime support Node 18+. Git is required for worktree comparisons. Choose project installation to scope the Skills to one repository. Personal installations may be shared across clients using the same directory. Cursor remote sessions and GitHub Copilot cloud surfaces follow their own discovery and policy settings. [Agent Skills standard](https://agentskills.io/specification) · [Vercel Skills CLI](https://github.com/vercel-labs/skills)

Open a new agent session and describe the task in plain language. The host discovers the Skills and chooses when to load their instructions. It controls file access, local process execution and sandbox approvals. Writable engineering Skills bundle the Change Guard runtime entry point and can call it directly when Node, Git and permission to write local task state are available. With restricted tools, continue with authorized inspection and focused verification, and leave unavailable observations unknown.

## What we verified

The repository publishes 39 active Skills across three Packs (see [Skill Catalog](SKILL_CATALOG.md)).

- All six CLI targets above have verified project and personal installation paths, matching installed files, and working direct runtime invocation against isolated Git worktrees.
- Codex CLI has observed Skill discovery, body loading, automatic Change Guard calls, and report handling in isolated evaluation runs.
- Claude Code, Cursor, GitHub Copilot, Gemini CLI, and OpenCode have verified installation paths and standalone runtime checks; native host auto-invocation depends on each client's current Skills support.

See [Testing and Evaluation](TESTING_AND_EVALUATION.md) for current verification gates and multi-provider runner options.

## Upgrade or test a local build

Use `npx skills@latest check` and `npx skills@latest update` in the matching scope, adding `-g` for a personal installation. Re-run `add` to select more Skills. For the Repo Doctor npm installer, repeat the install command to update unmodified managed Skills. Add `--prune` to remove unchanged managed retired Skills. Unmanaged collisions stop installation. Use `--force` only to back up and replace modified managed Skills. See the [user manual](USER_MANUAL.md) for single, Recommended, Full and native plugin options.

For an isolated local test from a source checkout, supply the absolute path to the checkout's `skills` directory to `npx skills@latest add`, or pack and test a local tarball with `npm pack` followed by `npx --yes --package /absolute/path/repo-doctor-skills-<version>.tgz -- repo-doctor-skills install --target-dir /absolute/path/to/disposable-skills`.

### Host documentation

[Codex](https://developers.openai.com/codex/skills/) · [Claude Code](https://code.claude.com/docs/en/skills) · [Cursor](https://cursor.com/docs/skills) · [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills) · [Gemini CLI](https://geminicli.com/docs/cli/skills/) · [OpenCode](https://opencode.ai/docs/skills/)

For the isolated local marketplace, see [Local Codex Beta](LOCAL_CODEX_BETA.md).
