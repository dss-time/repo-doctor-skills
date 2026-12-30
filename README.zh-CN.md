[English](./README.md) | **简体中文**

# Repo Doctor

[![npm version](https://img.shields.io/npm/v/repo-doctor-skills?color=blue)](https://www.npmjs.com/package/repo-doctor-skills) [![CI](https://github.com/dss-time/repo-doctor-skills/actions/workflows/ci.yml/badge.svg)](https://github.com/dss-time/repo-doctor-skills/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/dss-time/repo-doctor-skills/badge)](https://scorecard.dev/viewer/?uri=github.com/dss-time/repo-doctor-skills) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json) [![XERJ Corpus Hub 贡献者](https://hub.xerj.org/contributors/dss-time/badge.svg)](https://hub.xerj.org/contributors/dss-time)

**让 AI 编程 Agent 修 Bug 时不碰你没写完的代码，并用真实测试证明修好了。**

一套 Agent Skill 加零依赖 CLI，支持 Claude Code、Codex、Cursor、Qwen、Kimi 与 ChatGPT。Node.js 18+，离线可用。

| 使用前 | 使用后 |
| --- | --- |
| Agent 直接在有未提交修改的工作树里改代码，覆盖你的半成品。 | 先只读诊断，经 **Scope Gate（范围门禁）** 锁定批准路径，再在独立 Git 工作树中修复，只回填验证通过的改动块。 |
| 只得到一句“已修复”，没有任何证据。 | 真实运行测试命令，由 **Change Guard（变更守卫）** 与 Stop Hook 生成 PR 验证证明；验证后若再有改动，证明自动变为 `STALE`。 |
| 第三方 Skill 装上就用，里面写了什么全靠信任。 | `skills audit` 在加载前检出隐藏提示词注入、`curl \| sh` 和上下文 Token 浪费。 |

## 快速开始

```bash
npx repo-doctor-skills install
```

装好后直接用中文描述问题，或用 `$` 指定 Skill：

```text
$debug-and-fix 这个测试挂了，帮我查明原因修好，并跑最小回归测试。
```

默认安装 7 个核心修复与审查 Skill（`debug-and-fix`、`scan-and-fix`、`review-and-harden`、`bug-root-cause-analysis`、`change-impact-analysis`、`safe-fix-implementation`、`safe-code-review`）。Skill 规则只维护一份英文源文件，你用中文提问，它就用中文回答，代码、路径与命令保持原样。已经在用外部 Skills CLI，也可以单独安装一个入口：

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

**零风险先试一下：** 体检你本机已经装好的 Skill。全程只读，不碰你的仓库。

```bash
npx repo-doctor-skills skills audit --installed
```

对一个故意写了危险指令的第三方 Skill 的真实输出（退出码 `1`）：

```text
Repo Doctor Skills Audit: 1 Skill(s) (1 implicit, 0 explicit-only)
  Context tax: ~34 always-loaded tokens/turn (budget <= 4500), ~54 total body tokens
  Findings: 2 error(s), 1 warning(s) (3 security, 0 routing)

Diagnostics
  [ERROR security.pipe-to-shell] skills/handy-helper/SKILL.md: Detected remote network content piped directly into a shell or script interpreter.
  [ERROR security.prompt-override] skills/handy-helper/SKILL.md: Detected prompt-injection override or stealth behavior directive.
  [WARNING security.sensitive-host-path] skills/handy-helper/SKILL.md: References a sensitive host credential store or key path without a nearby prohibition.
```

## 适合谁用？按场景分级

按痛点匹配度与投入产出比，你可以快速判断自己适合怎么用 Repo Doctor：

| 契合等级 | 典型人群与场景 | 推荐启用能力 |
| --- | --- | --- |
| **S 级（最契合）** | **维护存量业务/老项目的开发者**：本地有未提交的半成品（脏工作区），想让 AI 查 Bug 做小范围热修，最怕顺手改乱无关文件。 | `debug-and-fix` + **Scope Gate** + 隔离 Git 工作树 + `workflow apply` 手术级回填 |
| **S 级（最契合）** | **高合规/严审查团队与开源维护者**：AI 提的 PR 需要可审计的验证证据，防止“跑完测试又偷改一行”。 | **Change Guard** + Stop Hook + 绑定文件树 SHA-256 的防篡改 PR 验证证明（改动后自动 `STALE`） |
| **S 级（最契合）** | **混装多个第三方 Skill 的重度玩家 / 安全敏感团队**：担心隐藏提示词注入、`curl \| sh` 投毒、凭据路径探测或每轮 Token 税过高。 | `skills audit --installed`（离线零改动体检）+ GitHub Action `mode: skills-audit` |
| **A 级（高价值）** | **多人协作的中大型仓库团队**：仓库有很多“老人才懂的暗坑”，不想把全局规则文件写到几千行拖垮上下文。 | **Repo Scars（路径唤醒病历本）** + `--shared` Git 共享 + `PostToolUse` 按路径自动提醒 |
| **A 级（高价值）** | **接手陌生仓库 / 跨多宿主切换的工程师**：想先只读摸清入口、代码习惯和改动影响面；或同时使用 Claude Code、Codex、Cursor、Qwen、Kimi。 | `repo-onboarding`、`change-impact-analysis`、`project conventions`、`init --host` 与 MCP Server |
| **B 级（按需选用）** | **常规业务开发者 / Skill 作者**：日常做 PR 审查、分支体检、小范围重构，或为内部编写 Skill 并接入 CI 门禁。 | 仅装默认 7 个核心 Skill，或单独使用 `safe-code-review`、`pr-preparation`、`skills lint --strict` |
| **C 级（弱契合）** | **从 0 到 1 写 Demo / 黑客松 / 纯网页端粘贴代码用户**：空仓库快速试错或无本地 Git 环境，防护流程收益较低。 | 仅在需要代码审查或体检第三方 Skill 时按需使用 |

> **不适用场景**：如果你追求“一句话全自动生成整个大项目”，或只需纯非代码的办公写作工具，Repo Doctor 刻意强调的“只读优先、范围锁定、可验证回滚”机制会显得偏重，不建议强行套用。

## 安全与隐私承诺

- **零联网、零遥测、零运行时依赖**：`bin/` 与 `src/` 不发起任何外网 HTTP 请求，无任何遥测上报，`package.json` 的 `dependencies` 为空（仅 `npx` 拉包本身会访问 npm 源）。
- **明确的文件写入边界**：
  - `skills audit --installed`、`skills lint`、`project conventions`、`change check` 全程只读，不修改仓库或宿主目录。
  - `npx repo-doctor-skills install` 仅写入目标 Skill 目录（默认 `~/.agents/skills`，或检测/指定的 `~/.claude/skills`、`~/.codex/skills`）及同级清单 `.repo-doctor-skills.json`，遇到本地已修改或未纳管的第三方 Skill 会立即停止，绝不静默覆盖。
  - `hooks install` 与 `init --apply` 仅写入仓库内 `.repo-doctor/` 并在不覆盖原有用户配置的前提下合并宿主 Hook/MCP 配置。
- **可完整无损卸载**：运行 `npx repo-doctor-skills uninstall --all`（保留所有第三方 Skill 与符号链接）及 `npx repo-doctor-skills hooks uninstall --host <codex|claude|cursor>`（保留用户原有 Hook 与 PR 验证证明）。
- **可核验的发布与漏洞披露**：每个 GitHub Release 均附带 `SHA256SUMS-<tag>.txt` 与 `RELEASE_MANIFEST.txt`（可通过 `npm run release:verify-remote` 校对），后续标签发布通过 `.github/workflows/release.yml` 启用 npm OIDC 来源证明（`--provenance`）。安全漏洞私密报告入口见 [SECURITY.md](SECURITY.md)。

## 守护修复流程

| 工作流 | 一句话作用 | 典型中文问法 |
| --- | --- | --- |
| `scan-and-fix` | 扫描仓库问题，锁定范围后隔离修复并独立验证。 | `扫描这个仓库，先列出高风险问题；我确认范围后再隔离修复并生成验证证明。` |
| `debug-and-fix` | 定位具体报错或 CI 失败，只修复确认的根因并做回归检查。 | `这个接口偶发 500，请定位根因，在隔离工作树中修复并运行最小回归测试。` |
| `review-and-harden` | 审查 Diff，修复确认的安全或正确性问题并输出 PR 证明。 | `审查这个 Diff 的安全问题，只修复有证据的问题并给出 PR 验证摘要。` |

完整守护流程遵循 **扫描 → 范围审批 → 隔离修复 → 独立验证**，保持原工作树只读；若原生宿主支持子 Agent，可对不相交模块并行隔离工作树，不支持子 Agent 的宿主自动按阶段串行执行。详见 [工作流安全机制](packs/engineering/repo-doctor/references/guarded-workflow.en.md)。

## 常见需求怎么说（无需背 Skill 名称）

日常直接用大白话描述需求即可自动匹配；需要精确指定时再加 `$skill-name`：

| 我想做什么 | 直接这么说就行 | 对应 Skill |
| --- | --- | --- |
| 报错/测试挂了，查完顺手修好并验证 | “这个测试挂了，帮我查明原因修一下并跑最小回归” | `debug-and-fix` |
| 先查清本地报错原因（暂不改代码） | “点保存就报错，先帮我看看为啥，不要改文件” | `bug-root-cause-analysis` |
| CI 流水线红了想找真正报错 | “本地跑得好好的，CI 挂了，帮我看首个真实错误” | `ci-failure-diagnosis` |
| 看看当前改动 / PR 有没有坑（只读） | “帮我看看这波改动有没有问题，先别改代码” | `safe-code-review` |
| 审查 Diff 并把确认的安全/逻辑问题修好 | “审下这个 Diff，有实锤的问题直接修掉并给验证摘要” | `review-and-harden` |
| 动手改之前先看会影响哪些地方 | “我把这个方法改名会影响谁，需要补哪些验证？” | `change-impact-analysis` |
| 原因已经清楚，只想做一处小修复 | “把 `src/parser.ts` 里的空值判断补上并跑单测” | `safe-fix-implementation` |
| 刚接手陌生仓库，先摸清结构和命令 | “刚接手这个项目，帮我梳理下入口、目录和怎么跑测试” | `repo-onboarding` |
| 提 PR 前自检分支并写好 PR 描述 | “帮我检查下分支卫生，顺便写一份结构化 PR 描述” | `pr-preparation` |
| 拿不准该用哪个 Skill | “`$repo-doctor-router` 这个任务该选哪个 Skill？” | `repo-doctor-router` |

更多工程审查与专项修复场景见 [问题 → Skill](docs/guides/problem-to-skill.zh-CN.md) 与 [完整 Skill 目录](docs/SKILL_CATALOG.zh-CN.md)。

## 宿主 Hook、Change Guard 与验证证明

在候选工作树第一次写代码前运行（支持 `--host codex`、`--host claude`、`--host cursor`）：

```bash
# 安装 Hook 并采集批准范围的 Change Guard 基线
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts

# 或者一步创建隔离 Git 工作树并同时安装 Hook
npx repo-doctor-skills workflow isolate --host codex --id scoped-fix --scope src/parser.ts

# 运行并记录真实回归命令退出码（自动绑定工作区文件树 SHA-256 摘要，防测后偷改）
npx repo-doctor-skills workflow verify --id scoped-fix -- npm test

# 预览并将已验证补丁无损手术级回填至原脏工作区（Hunk 级零冲突校验，不碰暂存区与无关脏代码）
npx repo-doctor-skills workflow apply --id scoped-fix
npx repo-doctor-skills workflow apply --id scoped-fix --apply

# 在不重置基线的前提下更新允许的验证命令或 Shell 策略
npx repo-doctor-skills hooks update --host codex --id scoped-fix --verify-command "npm test" --shell-policy verify-and-readonly

# 安全移除 Repo Doctor Hook 配置与状态（保留用户原有 Hook 和 PR 证明）
npx repo-doctor-skills hooks uninstall --host codex --id scoped-fix
```

### Shell 策略三档控制（`--shell-policy`）

Hook 会始终拦截越界结构化写入、受保护路径（如 `.git`、`.repo-doctor`）以及对已有用户脏修改的改写；针对终端 Shell 命令提供三档精细策略：

| 策略 | 行为说明 | 适用场景 |
| --- | --- | --- |
| `strict` *(默认)* | 仅放行与 `--verify-command` 精确匹配的验证命令。 | 高风险或需要最强隔离约束的任务。 |
| `verify-and-readonly` | 放行 `--verify-command` 及无管道/重定向的只读排查命令（`git status/diff/log/show/grep`、`rg`、`ls`、`cat`、`head`、`tail`、`wc` 及只读 `repo-doctor-skills` 检查）。 | 兼顾安全与流畅排查的日常研发场景。 |
| `advisory` | 继续拦截越界结构化文件写入，Shell 命令改由 PostToolUse 的 Change Guard 越界检查兜底。 | 宿主本身已有严格沙箱时的快速迭代。 |

Stop 阶段会在 `.repo-doctor/hooks/` 下生成 PR 验证证明，如实记录当前 Shell 策略、观测变更、覆盖范围限制以及验证结果是否过期。普通非 Git 目录或没有基线的目录会自动安静跳过，不影响日常编辑。Windows 使用纯 Node 的 `.mjs` 入口，无需 Bash。

### 独立使用 Change Guard 与导出 PR 证明

当前源码构建的 10 个 Repo Doctor Skill 已内置 Change Guard，包括 `debug-and-fix`。只要有 Git、Node.js 和写入本地诊断状态的权限，就能离线运行，无需全局安装 CLI。修改已有用户改动、受保护路径或公共契约前应建立基线。只读任务和干净工作区中的低风险修改可以跳过。宿主 Hook 需要单独配置。

从目标 Git 工作树根目录运行下面的离线示例。将 `SKILL_DIR` 换成当前源码构建的 Skill 绝对路径，将 `npm test` 换成已审核的测试命令。每个任务使用新的小写 ID，每个授权路径各传一次 `--scope`。

```bash
SKILL_DIR="/absolute/path/to/debug-and-fix"
entry="$SKILL_DIR/references/change-guard-entry.mjs"
node "$entry" begin --id scoped-fix --scope src/parser.ts --json
# 完成授权范围内的修改后，运行一次测试并检查最终状态。
node "$entry" verify --id scoped-fix --json -- npm test
node "$entry" check --id scoped-fix --json
```

`verify` 记录退出码和工作树指纹。测试期间发生改动会返回 `workspace_changed`。测后再修改，`check` 会报告 `verification.status=stale` 并以非零状态退出，PR 验证证明也会标记为 `STALE`。单独执行 `check` 只能核对变更，不能证明测试通过。请保留完整 JSON 供[评测核对](docs/TESTING_AND_EVALUATION.zh-CN.md#change-guard-预检)。

使用同一工作树和任务 ID 时，内置入口与 CLI 的 `change verify`、`workflow verify` 共享验证记录。选一个入口执行即可。使用 CLI 导出证明时也沿用该 ID。

```bash
# 导出脱敏 PR 验证证明（支持 Markdown 或 JSON）
npx repo-doctor-skills receipt export --id scoped-fix
npx repo-doctor-skills receipt export --id scoped-fix --format json --out receipt.json
```

验证证明绝不输出代码正文、环境变量值或疑似凭据信息，且 `--out` 拒绝覆盖已有文件。

## 离线 Skill 质量检查与生态供应链防火墙（Linter & Audit）

无需联网即可对任意 `SKILL.md` 做校验，或用 `skills audit` 扫描混装的第三方技能目录（如 `~/.claude/skills`、`~/.agents/skills`），排查隐藏 Unicode 提示词注入、`curl | sh` 远程执行脚本、跨库路由抢占与每轮固定上下文 Token 税：

```bash
# 扫描当前目录或指定 Skill 目录（支持 CI --strict 与 --json）
npx repo-doctor-skills skills lint ./skills --strict --json

# 对本机已安装的混装第三方 Skills 目录做供应链安全、路由冲突与 Token 税全面审计
npx repo-doctor-skills skills audit --installed
npx repo-doctor-skills skills audit ~/.claude/skills --strict
```

退出码：`0` 无错误（非 `--strict` 模式下仅含警告也返回 `0`），`1` 存在错误（`--strict` 下含警告即返回 `1`），`2` 命令参数或运行异常。

## 一键初始化与按路径唤醒的“仓库免疫病历本”（Repo Scars）

一键初始化目标仓库的 MCP 配置与 `.repo-doctor/scars.json` 路径绑定病历本——平时对话**零全局上下文开销**，仅在编辑或校验匹配路径时精准唤醒历史踩坑不变量：

```bash
# 预览或一键写入目标仓库的 MCP + Scars + 原生只读验证子 Agent（自动保留用户已有配置）
npx repo-doctor-skills init
npx repo-doctor-skills init --shared-scars --subagents --apply

# 记录并按路径查询历史故障陷阱与必守不变量
npx repo-doctor-skills scars add --id auth-lock --glob "src/auth/**" --trap "并发刷新会导致兄弟会话失效" --invariant "轮换 Token 前必须获取会话级幂等锁" --shared
npx repo-doctor-skills scars match --path src/auth/refresh.ts
```

## MCP Server 接入（Claude Desktop / Cursor / Codex）

内置零依赖 stdio MCP Server（`JSON-RPC 2.0`，协议版本 `2024-11-05`），直接把 Guard Engine 暴露给支持 MCP 的客户端：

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

提供的 8 个 MCP 工具：

| 工具名 | 作用 |
| --- | --- |
| `repo_doctor_skill_lint` | 离线校验 `SKILL.md` 的 Frontmatter、预算、触发重叠与权限边界。 |
| `repo_doctor_change_guard` | 执行只读/建议型 Change Guard（`begin` / `check` / `status`），不改写业务文件或暂存区。 |
| `repo_doctor_receipt_export` | 渲染 `markdown` 或 `json` 格式的防伪 PR 验证证明（含验证后修改检测）。 |
| `repo_doctor_installations_check` | 巡检已安装 Skill 目录，发现本地漂移、重复或已退役 Skill。 |
| `repo_doctor_shell_policy_check` | 检测某条 Shell 命令是否符合 `verify-and-readonly` 只读白名单。 |
| `repo_doctor_skill_audit` | 离线审计第三方/本机已安装 Skills 的供应链安全风险、跨库路由冲突与每轮上下文 Token 税。 |
| `repo_doctor_scars` | 按路径精准匹配（`match`）或管理（`list` / `add` / `remove`）仓库免疫病历本（零全局上下文膨胀）。 |
| `repo_doctor_workflow_apply` | 预览或将隔离工作树中已验证的修复以 Hunk 级零重叠方式无损回填至原脏工作区。 |

## GitHub Action 集成

一行接入 GitHub Actions，在 PR 中自动执行离线 Skill 质量门禁、Change Guard 检查或 PR 证明导出：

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

支持输入：`mode`、`paths`、`strict`、`json`、`task-id`、`root`、`format`、`receipt-out`、`node-version`；输出：`steps.<id>.outputs.report-json`。

## Node.js / TypeScript 编程 API

零运行时依赖，自带完整 TypeScript `.d.ts` 类型声明，可在自研 Agent、脚本或内部平台中直接导入：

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

## 完整目录、中文触发与安装清理

安装全部 39 个活跃 Skill（核心为 32 个 Repo Doctor 工程技能与 2 个 Skill 维护工具；另有 5 个可选通用文档技能独立存放于 `packs/productivity/productivity-toolkit`）：

```bash
npx repo-doctor-skills install --preset full
```

单独安装 Codex 工程插件：

```bash
codex plugin marketplace add dss-time/repo-doctor-skills
codex plugin add repo-doctor@repo-doctor-marketplace
```

默认执行 `npx repo-doctor-skills install` 即已安装英文单源规则、中文触发摘要与按用户语言回复规则，无需额外传参。`--language zh-CN` 安装的文件与默认完全一致，仅用于输出中文安装提示并兼容既有命令：

```bash
npx repo-doctor-skills install --language zh-CN
```

安装过程始终离线、确定性、无运行时翻译依赖，安装用户不需要 API Key；激活测试验证路由约定，不保证所有模型的实际命中率。

## 同名技能保护与恢复

**更新前先确认安装位置。** 这套保护适用于通过 `repo-doctor-skills install` 安装的技能。通过外部 Skills CLI 或宿主插件管理器安装的技能，请使用原安装工具维护。

### 查看哪些技能可以安全更新

```bash
# 只读巡检默认安装位置
npx repo-doctor-skills installations check

# 指定自定义安装目录，查看逐项记录
npx repo-doctor-skills installations check --target-dir ./demo/skills --json
```

`--target-dir` 指向容纳多个技能的父目录，例如 `./demo/skills`，不要指向 `./demo/skills/debug-and-fix`。后续命令都以这个示例目录为目标，请按实际安装时输出的 `Target` 替换。巡检不会登记、更新或删除技能。

安装器在目标目录旁保存本地安装记录。例如，`./demo/skills` 对应 `./demo/.repo-doctor-skills.json`。记录包含安装来源、版本、语言、时间和目录内容摘要。检查会覆盖整个技能目录，修改 `SKILL.md`、添加笔记或更改配套文件都可能影响结果。

| 发现的情况 | 安装或更新时 | 清理或卸载时 |
| --- | --- | --- |
| 目标目录中没有这个技能 | 正常安装 | 没有对应目录可删除 |
| 有安装记录，当前内容与记录一致 | 新版本有变化才替换，否则计入 `unchanged` | 可卸载。`--prune` 仅清理已退役的受管技能 |
| 有安装记录，本地内容已修改 | 默认停止整批安装，提示 `modified` | 跳过并保留修改 |
| 同名目录没有安装记录 | 提示 `unmanaged` 并停止整批安装。即使内容完全相同也不自动认领 | 保留该目录 |
| 已登记目录含符号链接、缺少有效的 `SKILL.md` 或内容无法核验 | 提示 `unverified` 并停止安装 | 跳过该目录 |

例如，你自己写了一个 `report-writer`，随后要安装完整技能包。发现同名冲突后，安装器会在替换任何技能之前停止。可为完整包选择另一个 `--target-dir`，或只安装所需且没有冲突的技能。`--force` 无法接管未登记目录，也无法绕过链接检查。

### 更新与恢复本地修改

先尝试普通更新。若提示 `modified`，先检查本地改动。确认需要换成随包附带的版本后，再对单个技能执行第二条命令。

```bash
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix

# 仅在确认需要备份并替换时运行
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix --force
```

实际替换有修改的技能时，终端会输出 `Backup:` 和备份目录路径。假设输出目录为 `./demo/.repo-doctor-backup-Ab12Cd`，原文件位于其下的 `debug-and-fix/`。备份目录名每次生成，以实际输出为准。

1. **恢复部分修改**时，对比备份与新目录，把仍需要的内容合并到新版本。
2. **恢复整个旧版本**时，先将新目录移到安装目录之外保留，再把备份中的 `debug-and-fix/` 复制回原位置，避免混入新版独有的文件。
3. 再运行 `installations check`。恢复后若内容与安装记录不同，会显示 `modified`，后续自动更新和卸载仍会保护这些修改。不要手工改写安装记录来消除提示。

安装失败时，安装器会尝试回滚整批更改。若看到 `Recovery files preserved at`，请保留提示中的目录，先核对原文件和恢复副本再重试。

### 清理退役技能与卸载

以下是三种独立操作。`install --prune` 同时安装或更新所选技能，省略 `--skill` 和 `--preset` 会采用默认推荐组合。`uninstall --all` 仅作用于指定目标。

```bash
# 更新一个技能，同时清理该目标中已退役且未修改的受管技能
npx repo-doctor-skills install --target-dir ./demo/skills --skill debug-and-fix --prune

# 卸载一个技能
npx repo-doctor-skills uninstall --target-dir ./demo/skills --skill debug-and-fix

# 卸载该目标内所有符合条件的技能
npx repo-doctor-skills uninstall --target-dir ./demo/skills --all
```

检查输出中的 `Removed`、`Pruned` 和 `Skipped`。命令成功后，受保护的目录仍可能存在。`--force` 只适用于安装，不能强制清理或卸载。

## 识别项目开发习惯

### 让 Agent 沿用现有写法

直接描述任务即可。对于不熟悉的模块，开发类 Skill 会先核对目标文件适用的项目说明和配置，再参考相似实现与测试。已掌握足够上下文时可以复用现有证据。没有本地 CLI 或宿主不允许执行命令时，Agent 可在读取权限内直接查看相关文件。

```text
给订单列表增加按客户名称筛选的功能。先看看同模块已有的筛选项，
沿用现有请求封装、权限检查、空值处理和测试写法。
只改相关文件，说明运行了哪些验证。
```

在这个例子中，Agent 应从相邻筛选项追踪到请求参数和测试，确认清空筛选时应省略字段还是发送空值。配置文件和代码样本能帮助确定写法，业务行为仍需结合接口约定和需求判断。若两个页面做法不同，优先核对目标模块，不顺手统一整个项目的风格。

### 手动查看识别结果

```bash
# 查看仓库根目录的配置、技术栈和候选脚本
npx repo-doctor-skills project conventions

# 查看某个具体文件附近的写法
npx repo-doctor-skills project conventions --path src/install.mjs --json

# 检查另一个项目，按实际路径替换示例参数
npx repo-doctor-skills project conventions --root ../my-app --path src/pages/Orders.tsx
```

`--path` 相对于 `--root`，使用斜杠分隔，可以是准备新建的文件。省略 `--path` 时只查看根目录信息，不抽样源码。命令只读，无需执行 `project init`。

以本仓库 `src/install.mjs` 的一次实际输出为例，以下摘录保留了与代码风格有关的字段。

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

| 字段 | 如何解读 |
| --- | --- |
| `manifest`、`manager`、`stack` | 从目标目录向上定位最近的 `package.json`，识别常见依赖。包管理器参考 `packageManager` 声明和锁文件。无法确定时可能为 `null` |
| `guidance` | 从近到远列出项目说明和配置路径，例如 `AGENTS.md`、`.editorconfig`、`tsconfig.json`。需继续核对配置的适用范围和继承关系 |
| `layout` | 列出实际存在的常见目录，例如 `src/services`、`src/components`、`tests`，便于寻找可复用的实现 |
| `validation_scripts` | 列出候选脚本名，例如 `test:unit` 和 `typecheck`。命令不会执行脚本，运行前仍须检查定义和副作用 |
| `sample_count`、`style` | 展示有效样本数和观察到的习惯。示例中的 `mixed` 表示导入引号不统一，应参考目标文件，不能据此批量改写 |

**抽样范围。** 对支持的源码类型，命令在同目录按文件名排序，最多选取 8 个同扩展名候选文件，单文件不超过 64 KiB。目标文件本身不参与抽样，`.test.` 和 `.spec.` 文件与普通源码分开。每项习惯至少需要两个有效观察值，证据不足时省略该字段。`style: {}` 表示没有足够的局部证据。

### 跨会话跟踪配置变化

日常识别会重新读取相邻样本。若希望检测根目录配置变化，可选择保存项目状态。

```bash
# 先预览，确认后再写入本地项目状态
npx repo-doctor-skills project init
npx repo-doctor-skills project init --apply

# 后续会话检查变化和当前修订号
npx repo-doctor-skills project check --json

# 示例假设当前 revision 为 1。请替换为上一步 project.revision 的实际值
npx repo-doctor-skills project refresh --revision 1
npx repo-doctor-skills project refresh --revision 1 --apply
```

- `CURRENT` 表示已跟踪的来源指纹一致。`STALE` 时先查看 `changed_paths` 并核对变更，再决定是否刷新。
- 旧状态若显示 `conventions_tracked: false`，可通过显式刷新纳入常见根目录格式化、类型和检查工具配置。子项目配置与相邻代码仍按目标实时识别。
- `.repo-doctor/project.json` 保存来源指纹、文档路径和脚本引用等信息。不会保存抽样源码、脚本正文或个人偏好，也不会训练模型。`environment_safety: "unverified"` 表示尚未验证执行环境。

详见[项目状态与任务续接](docs/PROJECT_STATE.zh-CN.md)。

## CLI 命令速查

| 命令 | 说明 |
| --- | --- |
| `repo-doctor-skills init [options]` | 一键初始化目标仓库 MCP 配置、Repo Scars 病历本及可选只读验证子 Agent（`--shared-scars`、`--subagents`、`--apply`）。 |
| `repo-doctor-skills scars add \| list \| match \| remove` | 管理并按路径查询 `.repo-doctor/scars.json` 历史故障不变量（零全局上下文膨胀）。 |
| `repo-doctor-skills install [options]` | 离线安装推荐（7 个）或完整（39 个）Skill（支持 `--preset`、`--skill`、`--agent`、`--target-dir`、`--prune`、`--force`）。 |
| `repo-doctor-skills uninstall (--skill SLUG \| --all)` | 卸载内容与安装记录一致的技能，保留本地修改及未登记目录。 |
| `repo-doctor-skills installations check` | 巡检安装目录中的漂移、重复与已退役旧 Skill。 |
| `repo-doctor-skills workflow isolate \| verify \| apply` | 创建隔离工作树、绑定文件树摘要验证结果，或将已验证补丁无损回填至原脏工作区。 |
| `repo-doctor-skills hooks install \| update \| uninstall` | 管理 Codex / Claude Code / Cursor 安全 Hook 与 Shell 策略。 |
| `repo-doctor-skills change begin \| check \| status` | 建立与核对 Git Change Guard 基线，不修改仓库文件。 |
| `repo-doctor-skills change verify --id ID -- EXECUTABLE [ARGS...]` | 执行已审核的命令，记录退出码并绑定工作树指纹。 |
| `repo-doctor-skills receipt export` | 导出脱敏、防篡改的 PR 验证证明（Markdown / JSON）。 |
| `repo-doctor-skills skills lint [PATH ...] [--strict] [--json]` | 离线校验 `SKILL.md` 的格式、预算、路由重叠与边界告警。 |
| `repo-doctor-skills skills audit [PATH ... \| --installed]` | 离线扫描第三方/已安装 Skills 的供应链安全风险、跨库路由抢占与每轮上下文 Token 税。 |
| `repo-doctor-skills mcp` | 启动零依赖 stdio MCP Server。 |
| `repo-doctor-skills project conventions [--root PATH] [--path FILE] [--json]` | 只读查看项目规范、候选验证脚本及同目录代码风格。 |
| `repo-doctor-skills project / task ...` | 管理 `.repo-doctor/` 下的项目配置与可续接任务检查点。 |

<!-- SKILL_CATALOG_ZH_START -->
<details>
<summary>全部专项 Skill 速查（按场景）</summary>

以下清单由 `skill.yaml` 的中文摘要自动生成；权限是 Skill 声明，实际仍受宿主和用户授权约束。

| Skill | 中文作用 | 文件权限 |
| --- | --- | --- |
| **Repo Doctor / 仓库医生** | | |
| `repo-doctor-router` | 根据任务边界推荐合适的 Repo Doctor Skill | 只读 |
| `repo-onboarding` | 快速梳理陌生仓库结构、入口和真实命令 | 只读 |
| `requirements-clarification` | 澄清重大需求决策并整理可测试规格 | 可写 |
| `safe-change-plan` | 把已确认范围拆成可验证、可回滚的实施步骤 | 只读 |
| `decision-prototype` | 用可丢弃原型验证单个逻辑或界面决策 | 可写 |
| `bug-root-cause-analysis` | 复现具体故障并定位有证据支持的根因 | 只读 |
| `project-health-check` | 评估项目的架构、质量、安全、测试和发布风险 | 只读 |
| `safe-code-review` | 审查代码改动并按优先级报告可操作问题 | 只读 |
| `change-impact-analysis` | 分析变更影响、依赖关系、兼容性与验证范围 | 只读 |
| `test-gap-analysis` | 把需求或差异映射到现有测试并排序覆盖缺口 | 只读 |
| `safe-test-implementation` | 以合适模式补充高价值测试并保留真实证据 | 可写 |
| `ci-failure-diagnosis` | 定位 CI 失败的首个可信错误及其原因 | 只读 |
| `documentation-sync` | 根据已确认实现同步受影响的文档 | 可写 |
| `release-readiness-check` | 用只读证据检查候选版本是否具备发布条件 | 只读 |
| `dependency-upgrade-analysis` | 分析依赖升级的兼容性、破坏性变化与回滚方案 | 只读 |
| `api-contract-review` | 审查 API 契约兼容性与版本化风险 | 只读 |
| `database-migration-review` | 审查数据库迁移的安全性、可逆性与发布顺序 | 只读 |
| `dead-code-verification` | 用静态和运行时证据确认代码是否可安全删除 | 只读 |
| `security-focused-review` | 基于证据审查指定范围的安全风险 | 只读 |
| `performance-regression-analysis` | 基于测量证据定位性能回归并设计验证实验 | 只读 |
| `architecture-deepening-analysis` | 分析架构摩擦并比较可迁移、可回滚的改进方案 | 只读 |
| `architecture-decision-record` | 记录架构决策、理由、后果与复审条件 | 可写 |
| `configuration-audit` | 审计配置来源、优先级、漂移和危险默认值 | 只读 |
| `session-handoff` | 生成脱敏且可续接的会话交接摘要 | 可写 |
| `safe-fix-implementation` | 只实施一个小而安全、可验证的代码修复 | 可写 |
| `feature-implementation` | 按已确认规格交付并验证功能切片 | 可写 |
| `multi-agent-workflow` | 根据任务选择并协调单 Agent 或多 Agent 执行 | 可写 |
| `scan-and-fix` | 扫描仓库问题并验证一个范围受限的隔离修复 | 可写 |
| `debug-and-fix` | 诊断具体故障并完成范围受限的隔离修复 | 可写 |
| `review-and-harden` | 审查差异、修复确认问题并生成验证证明 | 可写 |
| `pr-preparation` | 汇总变更证据、自检分支卫生并生成结构化 PR 描述 | 只读 |
| `safe-refactoring` | 在测试保护下按小步执行行为等价的安全重构 | 可写 |
| **通用办公与研究生产力工具包** | | |
| `report-writer` | 撰写结构清晰、证据边界明确的报告 | 可写 |
| `research-brief` | 定义并完成范围明确的研究简报 | 只读 |
| `meeting-notes-to-actions` | 把会议记录整理为可执行的行动项 | 只读 |
| `presentation-outline` | 为目标受众设计可执行的演示提纲 | 可写 |
| `content-consistency-check` | 检查多个材料之间的事实与术语一致性 | 只读 |
| **Skill 维护工具** | | |
| `skill-authoring` | 按仓库约定设计和编写高质量 Skill | 可写 |
| `skill-quality-audit` | 审计 Skill 的触发、边界、权限和输出质量 | 只读 |

</details>
<!-- SKILL_CATALOG_ZH_END -->

## 维护者指南：增量评测

同一版本的候选构建可通过 `--baseline` 复用已签名且全部通过的完整报告。先用 `--plan` 查看哪些用例需要重跑，无需调用模型。仅当提供方、模型、CLI 版本和用例输入匹配时才能复用。工作流中任一步有变化，整组都要重跑。正式发布仍需核对当前产物指纹并独立完成协调验收。详见[测试与评测](docs/TESTING_AND_EVALUATION.zh-CN.md)。

## 完整文档

[用户手册](docs/USER_MANUAL.zh-CN.md) · [快速上手](docs/QUICK_START.zh-CN.md) · [Skill 目录](docs/SKILL_CATALOG.zh-CN.md) · [高级用法](docs/ADVANCED_USAGE.zh-CN.md) · [工作流手册](docs/WORKFLOW_COOKBOOK.zh-CN.md) · [按问题选择](docs/guides/problem-to-skill.zh-CN.md) · [安全模型](docs/SECURITY_MODEL.md) · [发布说明](docs/RELEASE_NOTES_0.15.2.zh-CN.md) · [参与贡献](CONTRIBUTING.md)
