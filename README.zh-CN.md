[English](./README.md) | **简体中文**

# Repo Doctor

面向 AI 编程 Agent 的安全、范围受控、可验证代码修复工具集。零运行时依赖，支持 Node.js 18+，离线支持 Codex、Claude Code、Cursor、Qwen、Kimi 与 ChatGPT。

| 使用前 | 使用后 |
| --- | --- |
| Agent 直接在已有未提交修改的脏工作树中改代码，容易覆盖半成品。 | 先只读扫描、锁定批准路径，再在独立 Git 工作树中隔离修复。 |
| 只给你一段口头总结说“已修复”。 | 独立验证阶段运行真实回归命令，由 Change Guard 与 Stop Hook 基于观测证据输出 PR 验证证明。 |

## 当前稳定版 / 当前源码预览版

```bash
npx repo-doctor-skills install
```

默认安装 7 个核心推荐 Skill（`debug-and-fix`、`scan-and-fix`、`review-and-harden`、`bug-root-cause-analysis`、`change-impact-analysis`、`safe-fix-implementation`、`safe-code-review`）。以上 npm 命令安装当前已发布稳定版；未发布功能请在本地源码运行：

```bash
node bin/repo-doctor-skills.mjs install
```

本源码安装过程离线、确定性（`npx` 下载 npm 包本身可能需要网络）。Skill 规则只维护一份英文源文件，相比中英文全文同时加载通常可减少约一半规则上下文 Token（实际取决于 tokenizer）并保证更新同步；你可以直接用中文提问，Skill 会用你的语言回复，同时保持代码、路径、标识符和命令准确。

| 工作流 | 一句话作用 | 典型中文问法 |
| --- | --- | --- |
| `scan-and-fix` | 扫描仓库问题，锁定范围后隔离修复并独立验证。 | `扫描这个仓库，先列出高风险问题；我确认范围后再隔离修复并生成验证证明。` |
| `debug-and-fix` | 定位具体报错或 CI 失败，只修复确认的根因并做回归检查。 | `这个接口偶发 500，请定位根因，在隔离工作树中修复并运行最小回归测试。` |
| `review-and-harden` | 审查 Diff，修复确认的安全或正确性问题并输出 PR 证明。 | `审查这个 Diff 的安全问题，只修复有证据的问题并给出 PR 验证摘要。` |

也可以直接用外部 Skills CLI 单独安装英文入口：

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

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

更多场景与全部 39 个 Skill（含 `--preset full` 的专项审查与办公工具）见 [问题 → Skill](docs/guides/problem-to-skill.zh-CN.md) 与 [完整 Skill 目录](docs/SKILL_CATALOG.zh-CN.md)。

## 宿主 Hook、Change Guard 与验证证明

在候选工作树第一次写代码前运行（支持 `--host codex`、`--host claude`、`--host cursor`）：

```bash
# 安装 Hook 并采集批准范围的 Change Guard 基线
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts

# 或者一步创建隔离 Git 工作树并同时安装 Hook
npx repo-doctor-skills workflow isolate --host codex --id scoped-fix --scope src/parser.ts

# 运行并记录真实回归命令的退出码
npx repo-doctor-skills workflow verify --id scoped-fix -- npm test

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

```bash
# 在不修改 Git 暂存区和工作树的前提下建立/核对变更基线
npx repo-doctor-skills change begin --id scoped-fix --scope src/parser.ts
npx repo-doctor-skills change check --id scoped-fix --json
npx repo-doctor-skills change status --id scoped-fix

# 导出脱敏 PR 验证证明（支持 Markdown 或 JSON）
npx repo-doctor-skills receipt export --id scoped-fix
npx repo-doctor-skills receipt export --id scoped-fix --format json --out receipt.json
```

验证证明绝不输出代码正文、环境变量值或疑似凭据信息，且 `--out` 拒绝覆盖已有文件。

## 离线 Skill 质量检查（Linter）

无需联网即可对任意独立 `SKILL.md` 或目录做 Frontmatter 校验、Token 预算检查、触发路由重叠检测与无界副作用告警：

```bash
# 扫描当前目录或指定 Skill 目录
npx repo-doctor-skills skills lint ./skills

# CI 严格模式（警告也视为失败）并输出 JSON
npx repo-doctor-skills skills lint ./skills --strict --json
```

退出码：`0` 无错误（非 `--strict` 模式下仅含警告也返回 `0`），`1` 存在错误（`--strict` 下含警告即返回 `1`），`2` 命令参数或运行异常。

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

提供的 5 个 MCP 工具：

| 工具名 | 作用 |
| --- | --- |
| `repo_doctor_skill_lint` | 离线校验 `SKILL.md` 的 Frontmatter、预算、触发重叠与权限边界。 |
| `repo_doctor_change_guard` | 执行只读/建议型 Change Guard（`begin` / `check` / `status`），不改写业务文件或暂存区。 |
| `repo_doctor_receipt_export` | 渲染 `markdown` 或 `json` 格式的 PR 验证证明（不写文件）。 |
| `repo_doctor_installations_check` | 巡检已安装 Skill 目录，发现本地漂移、重复或已退役 Skill。 |
| `repo_doctor_shell_policy_check` | 检测某条 Shell 命令是否符合 `verify-and-readonly` 只读白名单。 |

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
      - uses: dss-time/repo-doctor-skills@v0.13.0
        with:
          mode: skills-lint   # skills-lint | change-check | receipt-export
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

## 完整目录、中文触发与安装清理

安装全部 39 个活跃 Skill（32 个 Repo Doctor 工程 Skill + 5 个通用办公与研究 Skill + 2 个 Skill 维护工具）：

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

日常巡检、清理历史 Skill 与卸载（绝不触碰无关的第三方 Skill）：

```bash
# 巡检已安装 Skill 的漂移、重复与旧版残留
npx repo-doctor-skills installations check

# 安装同时自动清理已下线/改名的历史 Repo Doctor Skill
npx repo-doctor-skills install --prune

# 卸载单个或全部 Repo Doctor Skill
npx repo-doctor-skills uninstall --skill debug-and-fix
npx repo-doctor-skills uninstall --all
```

安装过程始终离线、确定性、无运行时翻译依赖，激活测试验证路由约定，不保证所有模型的实际命中率。维护者如需在发布阶段制作中文派生材料，可在可丢弃的产物副本上显式运行 `node tools/translate-skills.mjs STAGING_DIRECTORY DICTIONARY.json`，使用经过审核的本地译文字典。它不属于安装流程，安装用户不需要 API Key，也不会被主构建或安装命令调用。

## CLI 命令速查

| 命令 | 说明 |
| --- | --- |
| `repo-doctor-skills install [options]` | 离线安装推荐（7 个）或完整（39 个）Skill（支持 `--preset`、`--skill`、`--agent`、`--target-dir`、`--prune`）。 |
| `repo-doctor-skills uninstall (--skill SLUG \| --all)` | 安全卸载已安装的 Repo Doctor Skill，不触碰第三方 Skill。 |
| `repo-doctor-skills installations check` | 巡检安装目录中的漂移、重复与已退役旧 Skill。 |
| `repo-doctor-skills workflow isolate \| verify` | 创建隔离工作树并安装 Hook，或记录真实回归命令的退出码。 |
| `repo-doctor-skills hooks install \| update \| uninstall` | 管理 Codex / Claude Code / Cursor 安全 Hook 与 Shell 策略。 |
| `repo-doctor-skills change begin \| check \| status` | 建立与核对 Git Change Guard 基线，不修改仓库文件。 |
| `repo-doctor-skills receipt export` | 导出脱敏 PR 验证证明（Markdown / JSON）。 |
| `repo-doctor-skills skills lint [PATH ...] [--strict] [--json]` | 离线校验 `SKILL.md` 的格式、预算、路由重叠与边界告警。 |
| `repo-doctor-skills mcp` | 启动零依赖 stdio MCP Server。 |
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

## 完整文档

[用户手册](docs/USER_MANUAL.zh-CN.md) · [快速上手](docs/QUICK_START.zh-CN.md) · [Skill 目录](docs/SKILL_CATALOG.zh-CN.md) · [高级用法](docs/ADVANCED_USAGE.zh-CN.md) · [工作流手册](docs/WORKFLOW_COOKBOOK.zh-CN.md) · [按问题选择](docs/guides/problem-to-skill.zh-CN.md) · [安全模型](docs/SECURITY_MODEL.md) · [发布说明](docs/RELEASE_NOTES_0.13.0.zh-CN.md) · [参与贡献](CONTRIBUTING.md)
