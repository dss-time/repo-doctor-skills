[English](./README.md) | **简体中文**

# Repo Doctor

Skill 规则只维护一份英文源文件，相比中英文全文同时加载，通常可减少约一半规则上下文 Token（实际取决于 tokenizer） 并保证更新同步；你可以直接用中文提问，Skill 会用你的语言回复，同时保持代码、路径、标识符和命令准确。

## 当前稳定版 / 当前源码预览版

```bash
npx repo-doctor-skills install
```

以上 npm 命令安装当前已发布稳定版，未发布功能请在本地源码运行：

```bash
node bin/repo-doctor-skills.mjs install
```

本源码安装过程离线、确定性；npx 获取 npm 包本身可能需要网络。安装后可以直接用中文自然语言调用端到端工作流：

| 工作流 | 一句话作用 | 典型中文问法 |
| --- | --- | --- |
| `scan-and-fix` | 扫描仓库问题，锁定范围后隔离修复并独立验证。 | `扫描这个仓库，先列出高风险问题；我确认范围后再隔离修复并生成验证证明。` |
| `debug-and-fix` | 定位具体报错或 CI 失败，只修复确认的根因并做回归检查。 | `这个接口偶发 500，请定位根因，在隔离工作树中修复并运行最小回归测试。` |
| `review-and-harden` | 审查 Diff，修复确认的安全或正确性问题并输出 PR 证明。 | `审查这个 Diff 的安全问题，只修复有证据的问题并给出 PR 验证摘要。` |

也可以直接安装某个英文入口：

```bash
npx skills@latest add dss-time/repo-doctor-skills --skill debug-and-fix
```

## 中文触发与清理

默认执行 `npx repo-doctor-skills install` 即已安装英文单源规则、中文触发摘要与按用户语言回复规则，无需额外传参。`--language zh-CN` 安装的文件与默认完全一致，仅用于输出中文安装提示并兼容既有命令：

```bash
npx repo-doctor-skills install --language zh-CN
```

安装过程始终离线、确定性、无运行时翻译依赖，激活测试验证路由约定，不保证所有模型的实际命中率。安装时附加 `--prune` 可清理已下线/改名的历史 Repo Doctor Skill；如需卸载，可运行 `npx repo-doctor-skills uninstall --skill SLUG` 或 `npx repo-doctor-skills uninstall --all`（不会触碰无关的第三方 Skill）。

维护者如需在发布阶段制作中文派生材料，可在可丢弃的产物副本上显式运行 `node tools/translate-skills.mjs STAGING_DIRECTORY DICTIONARY.json`，使用经过审核的本地译文字典。它不属于安装流程，安装用户不需要 API Key，也不会被主构建或安装命令调用。

## 安装宿主 Hook

在候选工作树第一次写代码前运行：

```bash
npx repo-doctor-skills hooks install --host codex --id scoped-fix --scope src/parser.ts
```

Claude Code 和 Cursor 分别使用 `--host claude` 与 `--host cursor`。Hook 会检查范围、受保护路径和已有用户修改；默认采用 `--shell-policy strict`（仅放行精确匹配的 `--verify-command`），日常排查可使用 `--shell-policy verify-and-readonly`（额外放行无管道/重定向的只读排查命令如 `git diff/status/log`、`rg`、`cat`、`head`、`wc`），或 `--shell-policy advisory`（依赖 PostToolUse 越界兜底并继续拦截结构化写入）；Stop 阶段生成的 PR 证明会如实记录当前 Shell 策略。可用 `hooks update --host codex --id scoped-fix [--verify-command COMMAND | --clear-verify-command] [--shell-policy strict|verify-and-readonly|advisory]` 调整策略，用 `hooks uninstall --host codex [--id scoped-fix]` 安全移除 Repo Doctor Hook 配置与状态（保留用户原有 Hook 和 PR 证明）。普通非 Git 目录或没有 Change Guard 基线的目录会安静跳过，不影响日常编辑。Windows 使用纯 Node 的 `.mjs` 入口，无需 Bash。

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

完整说明：

[用户手册](docs/USER_MANUAL.zh-CN.md) · [Skill 目录](docs/SKILL_CATALOG.zh-CN.md) · [高级用法](docs/ADVANCED_USAGE.zh-CN.md) · [按问题选择](docs/guides/problem-to-skill.zh-CN.md) · [参与贡献](CONTRIBUTING.md)
