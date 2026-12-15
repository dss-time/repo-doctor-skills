# Agent 安装与兼容性

[English](AGENT_COMPATIBILITY.md)

在项目中运行 `npx skills@latest add dss-time/repo-doctor-skills`，选择你的 Agent。每个 Agent 选择一种安装方式即可。该命令跟随公开仓库默认分支。如需离线预设安装、Hooks、Change Guard 与 MCP 支持，请使用 `npx repo-doctor-skills install`。

## 定向安装

| Agent | 安装到项目 | 项目目录 | 加 `-g` 后的个人目录 |
| --- | --- | --- | --- |
| OpenAI Codex | `npx skills@latest add dss-time/repo-doctor-skills -a codex` | `.agents/skills` | `~/.agents/skills` |
| Claude Code | `npx skills@latest add dss-time/repo-doctor-skills -a claude-code` | `.claude/skills` | `~/.claude/skills` |
| Cursor | `npx skills@latest add dss-time/repo-doctor-skills -a cursor` | `.agents/skills` | `~/.agents/skills` |
| GitHub Copilot | `npx skills@latest add dss-time/repo-doctor-skills -a github-copilot` | `.agents/skills` | `~/.agents/skills` |
| Gemini CLI | `npx skills@latest add dss-time/repo-doctor-skills -a gemini-cli` | `.agents/skills` | `~/.agents/skills` |
| OpenCode | `npx skills@latest add dss-time/repo-doctor-skills -a opencode` | `.agents/skills` | `~/.agents/skills` |

这些目录在 macOS 上使用 Vercel Skills CLI 及隔离用户目录实测。Repo Doctor 自带 CLI 和内置 Change Guard 运行时支持 Node 18+，工作区比较需要本地 Git。项目安装只用于当前仓库，个人目录可能被多个客户端共享。Cursor 远程会话和 GitHub Copilot 云端按各自入口的发现规则与策略加载。 [Agent Skills 开放标准](https://agentskills.io/specification) · [Vercel Skills CLI](https://github.com/vercel-labs/skills)

安装后打开新会话，用自然语言描述任务。由宿主发现 Skills、决定何时加载正文，并管理文件访问、进程执行及沙箱授权。可写工程 Skills 各自携带所需的 Change Guard 运行时资源，在 Node、Git 和项目本地状态权限可用时可直接调用；工具受限时，继续进行已授权的检查和业务验证，无法获知的观察结果保持未知。

## 已验证的范围

仓库当前共发布 39 个 active Skills，分布于 3 个 Pack（详见 [Skill 目录](SKILL_CATALOG.zh-CN.md)）。

- 上述六个 CLI 定向目标均已验证项目级与个人级安装路径、安装文件一致性，以及在隔离 Git 工作树中的独立运行时调用。
- Codex CLI 已在隔离评测中观测到 Skill 发现、正文加载、自动调用 Change Guard 与报告处理。
- Claude Code、Cursor、GitHub Copilot、Gemini CLI 和 OpenCode 已验证安装路径与独立运行时；宿主内的原生自动调用取决于各客户端当前的 Skills 支持能力。

最新验证门禁与多宿主评测方式见[测试与评测](TESTING_AND_EVALUATION.zh-CN.md)。

## 更新或本地隔离测试

使用 `npx skills@latest check` 与 `npx skills@latest update` 检查和更新，个人范围附加 `-g`。新增选项时重新运行 `add`。Repo Doctor npm 安装器仅自动更新已登记且未修改的技能，附加 `--prune` 可清理已登记且未修改的退役技能。未登记的同名目录会阻止安装。使用 `--force` 可备份并替换已登记的本地修改。单项、推荐、全量及原生插件选项见[使用手册](USER_MANUAL.zh-CN.md)。

从本地源码检出进行隔离测试时，可将检出目录的 `skills` 绝对路径传给 `npx skills@latest add`，或运行 `npm pack` 后用 `npx --yes --package /absolute/path/repo-doctor-skills-<version>.tgz -- repo-doctor-skills install --target-dir /absolute/path/to/disposable-skills` 验证隔离安装。

### 宿主官方文档

[Codex](https://developers.openai.com/codex/skills/) · [Claude Code](https://code.claude.com/docs/en/skills) · [Cursor](https://cursor.com/docs/skills) · [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills) · [Gemini CLI](https://geminicli.com/docs/cli/skills/) · [OpenCode](https://opencode.ai/docs/skills/)

Codex 的独立本地市场试用见[本地 Codex Beta](LOCAL_CODEX_BETA.zh-CN.md)。
