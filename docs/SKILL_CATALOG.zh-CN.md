# Repo Doctor Skills 完整目录

> 此文件由 `tools/generate-skill-catalog.mjs` 基于 `packs/`、activation contracts 和插件 UI 元数据确定性生成。请勿手工编辑；运行 `node tools/generate-skill-catalog.mjs` 更新。

本目录对应项目版本 `0.14.0` 的当前工作树，收录 3 个 active Pack 中的 39 个 active Skill。当前其中 39 个配置了插件兼容产物和独立 ChatGPT ZIP，0 个仅进入常规跨平台构建产物。相邻 Skill 来自 329 条 activation contract 以及 canonical description 中明确提到的 Skill。

这里的 **beta** 表示已经可以公开使用并通过当前仓库的 contract、构建和文档验证，但仍需要真实环境反馈。v0.7.3 Skill 集合具有 GPT-6.1 Sol（low）317/317 次真实 Codex 调用 PASS 证据（不代表后续工作树修改已经重测），包括核心路由、双语工作流、模式、三态判定和权限边界。`stable` 也只表示成熟度更高，不代表绝对无 Bug。

权限字段表达 canonical 作者声明的意图，并不保证宿主平台会自动强制执行。实际读写、shell、网络和破坏性操作仍受宿主能力、用户授权和运行时安全控制约束。

调用示例使用不依赖平台符号的自然语言。Codex、ChatGPT 和其他平台的 `$`、`@` 或自然语言调用差异请见[用户操作手册](USER_MANUAL.zh-CN.md)。

## 字段说明

- **Canonical 用途与边界** 原样复用 canonical 双语 description；**适合使用 / 不应使用的例子** 来自双语 activation contract，并明确显示应转交的 Skill。
- **Activation contract 相邻 Skill** 是当前 Skill 的测试用例会转交、明确排除，或 description 明确引用的 Skill；它不是对所有可能路由关系的推测。
- **分发** 列出实际插件 UI 元数据和 ChatGPT 发布前缀；没有独立插件/ZIP 不代表 canonical Skill 不存在。
- 项目、Pack、插件和 Skill 使用分层 SemVer；项目版本不要求等于组件版本，Pack 与对应插件必须一致，Skill 可以独立演进。详见[版本政策](VERSIONING.zh-CN.md)。

## 1. Repo Doctor（Repo Doctor / 仓库医生）

- **Pack ID：** `engineering.repo-doctor`
- **Canonical：** `packs/engineering/repo-doctor/pack.yaml`
- **Active Skill：** 32
- **Pack 版本 / 状态：** `0.14.0` / `beta`
- **Canonical Pack 说明：** 用于理解、审查、诊断和安全修改软件仓库的公开安全技能包。
- **实际 active 清单：** `repo-doctor-router`、`repo-onboarding`、`requirements-clarification`、`safe-change-plan`、`decision-prototype`、`bug-root-cause-analysis`、`project-health-check`、`safe-code-review`、`change-impact-analysis`、`test-gap-analysis`、`safe-test-implementation`、`ci-failure-diagnosis`、`documentation-sync`、`release-readiness-check`、`dependency-upgrade-analysis`、`api-contract-review`、`database-migration-review`、`dead-code-verification`、`security-focused-review`、`performance-regression-analysis`、`architecture-deepening-analysis`、`architecture-decision-record`、`configuration-audit`、`session-handoff`、`safe-fix-implementation`、`feature-implementation`、`multi-agent-workflow`、`scan-and-fix`、`debug-and-fix`、`review-and-harden`、`pr-preparation`、`safe-refactoring`

### `repo-doctor-router` — Repo Doctor Router

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/repo-doctor-router/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.6` / `beta` / `read_only`
- **调用标识：** `repo-doctor-router`
- **执行配置：** 分类=`router`；默认=`fast`；允许隐式调用=否
- **中文作用：** 根据任务边界推荐合适的 Repo Doctor Skill
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to choose a Repo Doctor Skill or workflow for a repository task. Do NOT use for ordinary questions or requests with a clear Skill already.
- **适合使用的例子：** 我不知道该选哪个 Repo Doctor Skill，请先路由当前工程任务但不要执行推荐。
- **不应使用的例子：** 请直接把这个已确认的小型生产 Bug 修好并运行测试。 → 应转给 `safe-fix-implementation`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=none, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Repo Doctor Router；ChatGPT ZIP：`dist/chatgpt-skills/rd-repo-doctor-router.zip` / RD · Repo Doctor Router（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`decision-prototype`、`bug-root-cause-analysis`、`project-health-check`、`safe-code-review`、`test-gap-analysis`、`safe-test-implementation`、`ci-failure-diagnosis`、`architecture-deepening-analysis`、`session-handoff`、`safe-fix-implementation`

### `repo-onboarding` — Repo Onboarding

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/repo-onboarding/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.4` / `beta` / `read_only`
- **调用标识：** `repo-onboarding`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 快速梳理陌生仓库结构、入口和真实命令
- **Canonical 用途与边界（英文）：** Use when someone new to a repository needs its entry points, module map and test commands before editing. Do NOT use for a quick project summary or a question about one function.
- **适合使用的例子：** 刚接手这项目，从哪读起、怎么跑测试？
- **不应使用的例子：** 一句话解释一下这个项目是干嘛的。 → 应转给 当前没有匹配的仓库 Skill；停止并说明边界
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Repo Onboarding；ChatGPT ZIP：`dist/chatgpt-skills/rd-repo-onboarding.zip` / RD · Repo Onboarding（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`project-health-check`、`safe-code-review`、`safe-fix-implementation`

### `requirements-clarification` — Requirements Clarification and Specification

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/requirements-clarification/skill.yaml`
- **版本 / 状态 / 风险：** `0.3.1` / `beta` / `safe_edit`
- **调用标识：** `requirements-clarification`
- **执行配置：** 分类=`lightweight`；默认=`fast`；允许隐式调用=是
- **中文作用：** 澄清重大需求决策并整理可测试规格
- **Canonical 用途与边界（英文）：** Use when a feature request leaves consequential decisions open or settled requirements need testable acceptance criteria. Do NOT use when an agreed specification is ready to implement.
- **适合使用的例子：** 写规格前先读取仓库，逐个关闭会改变权限、数据边界和兼容性的需求决策。
- **不应使用的例子：** 规格已经完整。请审查重命名这个公共 REST API 的契约兼容性，跨服务端、客户端、Schema、文档和测试分类破坏性、非破坏性及行为变化。 → 应转给 `api-contract-review`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Requirements Clarification and Specification；ChatGPT ZIP：`dist/chatgpt-skills/rd-requirements-clarification.zip` / RD · Requirements Clarification and Specification（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-change-plan`、`change-impact-analysis`、`api-contract-review`、`safe-fix-implementation`、`feature-implementation`

### `safe-change-plan` — Safe Change Plan

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/safe-change-plan/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.1` / `beta` / `advisory`
- **调用标识：** `safe-change-plan`
- **执行配置：** 分类=`lightweight`；默认=`fast`；允许隐式调用=是
- **中文作用：** 把已确认范围拆成可验证、可回滚的实施步骤
- **Canonical 用途与边界（英文）：** Use when a confirmed change needs an implementation sequence, dependencies and rollback steps. Do NOT use when requirements are still open or the user wants the change implemented now.
- **适合使用的例子：** 把这个已批准的大规格按可交付行为拆成可独立验证、标明依赖和并行机会的工作项。
- **不应使用的例子：** 需求仍有会改变兼容性的开放决策，请先逐项澄清。 → 应转给 `requirements-clarification`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Safe Change Plan；ChatGPT ZIP：`dist/chatgpt-skills/rd-safe-change-plan.zip` / RD · Safe Change Plan（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`bug-root-cause-analysis`、`change-impact-analysis`、`safe-fix-implementation`

### `decision-prototype` — Decision Prototype

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/decision-prototype/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `safe_edit`
- **调用标识：** `decision-prototype`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=否
- **中文作用：** 用可丢弃原型验证单个逻辑或界面决策
- **Canonical 用途与边界（英文）：** Use only when explicitly asked for a disposable prototype to answer one design, interaction or business-rule question. Do NOT use for a production feature or a decision already made.
- **适合使用的例子：** 用一个明确可丢弃的逻辑原型验证这个审批状态转换是否合理，只回答这一个问题。
- **不应使用的例子：** 这个功能连目标用户和业务规则都没想清楚，请先通过访谈关闭关键选择，不要写原型。 → 应转给 `requirements-clarification`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Decision Prototype；ChatGPT ZIP：`dist/chatgpt-skills/rd-decision-prototype.zip` / RD · Decision Prototype（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`safe-code-review`、`safe-fix-implementation`

### `bug-root-cause-analysis` — Bug Root Cause Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/bug-root-cause-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.3.3` / `beta` / `tool_execution`
- **调用标识：** `bug-root-cause-analysis`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 复现具体故障并定位有证据支持的根因
- **Canonical 用途与边界（英文）：** Use when a local crash, error, or unexpected result needs diagnosis, or when the user reports a bug without asking for a code fix yet. Do NOT use for CI failures or when the user asks to fix and verify the bug.
- **适合使用的例子：** 本地挂了，怎么回事？
- **不应使用的例子：** 请审查当前 PR 是否存在正确性和安全问题。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Bug Root Cause Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-bug-root-cause-analysis.zip` / RD · Bug Root Cause Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`、`safe-test-implementation`、`ci-failure-diagnosis`、`dependency-upgrade-analysis`、`database-migration-review`、`safe-fix-implementation`、`debug-and-fix`

### `project-health-check` — Project Health Check

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/project-health-check/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.4` / `beta` / `read_only`
- **调用标识：** `project-health-check`
- **执行配置：** 分类=`heavyweight`；默认=`standard`；允许隐式调用=否
- **中文作用：** 评估项目的架构、质量、安全、测试和发布风险
- **Canonical 用途与边界（英文）：** Use only when explicitly asked for a read-only health assessment of the whole repository without requesting fixes. Do NOT use for one bug, one diff, or a request to repair findings.
- **适合使用的例子：** 全面检查这个项目的架构、测试、安全和维护性
- **不应使用的例子：** 我刚接手这个项目，只想理解目录、入口和怎么运行，不要检查项目问题。 → 应转给 `repo-onboarding`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Project Health Check；ChatGPT ZIP：`dist/chatgpt-skills/rd-project-health-check.zip` / RD · Project Health Check（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `repo-onboarding`、`safe-code-review`、`test-gap-analysis`、`release-readiness-check`、`security-focused-review`、`safe-fix-implementation`

### `safe-code-review` — Safe Code Review

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/safe-code-review/skill.yaml`
- **版本 / 状态 / 风险：** `0.3.4` / `beta` / `read_only`
- **调用标识：** `safe-code-review`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 审查代码改动并按优先级报告可操作问题
- **Canonical 用途与边界（英文）：** Use when a concrete diff or pull request needs review for correctness, intent, and risk, including when the user does not ask to edit code. Do NOT use for drafting a PR description or when the user asks to fix findings.
- **适合使用的例子：** 帮我看下 PR。
- **不应使用的例子：** 对整个仓库做架构、依赖、测试、安全和维护性健康体检，不限于当前 diff。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Safe Code Review；ChatGPT ZIP：`dist/chatgpt-skills/rd-safe-code-review.zip` / RD · Safe Code Review（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`api-contract-review`、`security-focused-review`、`safe-fix-implementation`、`review-and-harden`、`pr-preparation`

### `change-impact-analysis` — Change Impact Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/change-impact-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.4` / `beta` / `read_only`
- **调用标识：** `change-impact-analysis`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 分析变更影响、依赖关系、兼容性与验证范围
- **Canonical 用途与边界（英文）：** Use when a proposed edit, rename or removal needs an assessment of affected callers and compatibility. Do NOT use for a specific API contract review or to implement the edit.
- **适合使用的例子：** 重命名这个公共函数会影响哪些调用方
- **不应使用的例子：** 影响分析已经确认，请把变更拆成原子、可验证、可回滚的实施步骤，但不要执行。 → 应转给 `safe-change-plan`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Change Impact Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-change-impact-analysis.zip` / RD · Change Impact Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`safe-change-plan`、`dependency-upgrade-analysis`、`dead-code-verification`、`safe-fix-implementation`

### `test-gap-analysis` — Test Gap Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/test-gap-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `test-gap-analysis`
- **执行配置：** 分类=`lightweight`；默认=`fast`；允许隐式调用=是
- **中文作用：** 把需求或差异映射到现有测试并排序覆盖缺口
- **Canonical 用途与边界（英文）：** Use when a change or requirement needs an assessment of missing test coverage. Do NOT use when the user asks to write the tests or diagnose why a test failed.
- **适合使用的例子：** 把这个认证 diff 映射到现有测试并分析缺口，不要写测试。
- **不应使用的例子：** 对整个仓库做健康检查，包括架构、安全、依赖和测试风险。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Test Gap Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-test-gap-analysis.zip` / RD · Test Gap Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`、`safe-test-implementation`、`safe-fix-implementation`

### `safe-test-implementation` — Safe Test Implementation

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/safe-test-implementation/skill.yaml`
- **版本 / 状态 / 风险：** `0.4.5` / `beta` / `safe_edit`
- **调用标识：** `safe-test-implementation`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 以合适模式补充高价值测试并保留真实证据
- **Canonical 用途与边界（英文）：** Use when asked to add a focused regression, characterization or test-first case for one behavior. Do NOT use when a production fix or a coverage assessment alone is requested.
- **适合使用的例子：** 修复尚未实现，请用 test_first 模式补最小测试，只修改测试和 fixture，并记录真实预期失败。
- **不应使用的例子：** 分析这个 diff 还缺哪些单元、集成和端到端测试，不要写测试。 → 应转给 `test-gap-analysis`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Safe Test Implementation；ChatGPT ZIP：`dist/chatgpt-skills/rd-safe-test-implementation.zip` / RD · Safe Test Implementation（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `bug-root-cause-analysis`、`test-gap-analysis`、`safe-fix-implementation`

### `ci-failure-diagnosis` — CI Failure Diagnosis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/ci-failure-diagnosis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `ci-failure-diagnosis`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 定位 CI 失败的首个可信错误及其原因
- **Canonical 用途与边界（英文）：** Use when a CI workflow or job fails and needs diagnosis, or when the user asks why CI is red without requesting a fix yet. Do NOT use for local runtime bugs or when the user also asks to apply a fix.
- **适合使用的例子：** CI 又红了，哪一步挂了？
- **不应使用的例子：** API 在本地运行时稳定返回 500，没有 CI 上下文，请定位根因。 → 应转给 `bug-root-cause-analysis`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / CI Failure Diagnosis；ChatGPT ZIP：`dist/chatgpt-skills/rd-ci-failure-diagnosis.zip` / RD · CI Failure Diagnosis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `bug-root-cause-analysis`、`project-health-check`、`safe-fix-implementation`、`debug-and-fix`

### `documentation-sync` — Documentation Sync

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/documentation-sync/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `safe_edit`
- **调用标识：** `documentation-sync`
- **执行配置：** 分类=`lightweight`；默认=`fast`；允许隐式调用=是
- **中文作用：** 根据已确认实现同步受影响的文档
- **Canonical 用途与边界（英文）：** Use when a confirmed code, API or configuration change needs matching README, examples or changelog updates. Do NOT use for implementing behavior or drafting an unrelated report.
- **适合使用的例子：** 实现和测试已经确认，请同步 README、API 文档、示例和 CHANGELOG，只改文档。
- **不应使用的例子：** 根因已确认：CLI 的成功分支把 exitCode 错设为 1。请实施这个最小生产修复、运行现有回归测试，再同步相应文档。 → 应转给 `safe-fix-implementation`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Documentation Sync；ChatGPT ZIP：`dist/chatgpt-skills/rd-documentation-sync.zip` / RD · Documentation Sync（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`safe-code-review`、`safe-fix-implementation`

### `release-readiness-check` — Release Readiness Check

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/release-readiness-check/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.5` / `beta` / `tool_execution`
- **调用标识：** `release-readiness-check`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 用只读证据检查候选版本是否具备发布条件
- **Canonical 用途与边界（英文）：** Use only when explicitly asked for a go/no-go decision on a specific release candidate. Do NOT use for publishing the release, preparing a PR or general repository health checks.
- **适合使用的例子：** 对候选 commit 执行发布门禁并给出 GO 或 NO-GO，不要 tag、push 或修改版本。
- **不应使用的例子：** 对整个仓库做广泛健康检查，包括架构、安全、依赖和长期维护风险。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Release Readiness Check；ChatGPT ZIP：`dist/chatgpt-skills/rd-release-readiness-check.zip` / RD · Release Readiness Check（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-fix-implementation`

### `dependency-upgrade-analysis` — Dependency Upgrade Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/dependency-upgrade-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `dependency-upgrade-analysis`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 分析依赖升级的兼容性、破坏性变化与回滚方案
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to assess a specific dependency upgrade for compatibility, risk and rollback. Do NOT use for applying the upgrade or general dependency inventory.
- **适合使用的例子：** 分析把 React 18 升级到目标版本的破坏性变化、生态兼容性和回滚方案，不要改依赖。
- **不应使用的例子：** 我要重命名内部模块，请分析调用方和普通代码影响。 → 应转给 `change-impact-analysis`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=optional
- **分发：** 插件：`repo-doctor` v0.14.0 / Dependency Upgrade Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-dependency-upgrade-analysis.zip` / RD · Dependency Upgrade Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`change-impact-analysis`、`safe-fix-implementation`

### `api-contract-review` — API Contract Review

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/api-contract-review/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `api-contract-review`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 审查 API 契约兼容性与版本化风险
- **Canonical 用途与边界（英文）：** Use when an API, event or SDK change needs review for compatibility between producers and consumers. Do NOT use for broad PR review or implementing an interface change.
- **适合使用的例子：** 专项审查这个 REST 接口的字段、错误码、分页、幂等和鉴权是否与客户端及 Schema 一致，不要改接口。
- **不应使用的例子：** 请对整个 PR 做普通正确性和可维护性代码审查。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / API Contract Review；ChatGPT ZIP：`dist/chatgpt-skills/rd-api-contract-review.zip` / RD · API Contract Review（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`change-impact-analysis`、`safe-fix-implementation`

### `database-migration-review` — Database Migration Review

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/database-migration-review/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `database-migration-review`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 审查数据库迁移的安全性、可逆性与发布顺序
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to review a proposed schema or data migration for locking, compatibility and rollback. Do NOT use to run the migration or diagnose unrelated queries.
- **适合使用的例子：** 审查这次数据库迁移的 up/down、回填、锁表、复制延迟和零停机发布顺序，不执行迁移。
- **不应使用的例子：** 需求和影响已经确认，请生成通用原子实施计划。 → 应转给 `safe-change-plan`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Database Migration Review；ChatGPT ZIP：`dist/chatgpt-skills/rd-database-migration-review.zip` / RD · Database Migration Review（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-change-plan`、`project-health-check`、`change-impact-analysis`、`safe-fix-implementation`

### `dead-code-verification` — Dead Code Verification

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/dead-code-verification/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `dead-code-verification`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 用静态和运行时证据确认代码是否可安全删除
- **Canonical 用途与边界（英文）：** Use when deciding whether a specific symbol, route, file or feature still has callers and is safe to remove. Do NOT use to delete it or conduct a repository-wide cleanup.
- **适合使用的例子：** 验证这个 handler 是否真是死代码，检查动态导入、路由、注册器和外部 API，证据不足不要建议删除。
- **不应使用的例子：** 我已经决定删除这个公共函数，请分析删除会影响哪些调用方。 → 应转给 `change-impact-analysis`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Dead Code Verification；ChatGPT ZIP：`dist/chatgpt-skills/rd-dead-code-verification.zip` / RD · Dead Code Verification（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`change-impact-analysis`、`safe-fix-implementation`

### `security-focused-review` — Security Focused Review

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/security-focused-review/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `security-focused-review`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 基于证据审查指定范围的安全风险
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to review a named change or component for security risks across a trust boundary. Do NOT use for general diff review or implementing fixes.
- **适合使用的例子：** 对认证边界做安全专项审查，先建立威胁模型并检查授权、注入和日志泄漏，不要攻击或修复。
- **不应使用的例子：** 请对整个仓库做架构、依赖、测试、安全和维护性健康体检。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=optional
- **分发：** 插件：`repo-doctor` v0.14.0 / Security Focused Review；ChatGPT ZIP：`dist/chatgpt-skills/rd-security-focused-review.zip` / RD · Security Focused Review（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`、`safe-fix-implementation`

### `performance-regression-analysis` — Performance Regression Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/performance-regression-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `performance-regression-analysis`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 基于测量证据定位性能回归并设计验证实验
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to investigate a measured slowdown against a known workload or baseline. Do NOT use for speculative tuning or implementing optimizations.
- **适合使用的例子：** 基于基线、工作负载和 profile 分析这个接口的性能回归，区分测量与推断，不要优化代码。
- **不应使用的例子：** 请普通审查这个 PR 的正确性、类型和可维护性问题。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Performance Regression Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-performance-regression-analysis.zip` / RD · Performance Regression Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`、`safe-fix-implementation`

### `architecture-deepening-analysis` — Architecture Deepening Analysis

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/architecture-deepening-analysis/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.2` / `beta` / `tool_execution`
- **调用标识：** `architecture-deepening-analysis`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 分析架构摩擦并比较可迁移、可回滚的改进方案
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to compare structural options for recurring friction across modules or callers. Do NOT use for implementing a refactor or recording an agreed decision.
- **适合使用的例子：** 分析三个调用方重复适配同一领域规则造成的架构摩擦，比较可迁移、可回滚的深化方案，不要重构。
- **不应使用的例子：** 全面检查整个仓库的架构、测试、安全和发布风险，不聚焦某个具体架构摩擦。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Architecture Deepening Analysis；ChatGPT ZIP：`dist/chatgpt-skills/rd-architecture-deepening-analysis.zip` / RD · Architecture Deepening Analysis（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-change-plan`、`project-health-check`、`safe-code-review`、`change-impact-analysis`、`safe-fix-implementation`

### `architecture-decision-record` — Architecture Decision Record

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/architecture-decision-record/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.2` / `beta` / `safe_edit`
- **调用标识：** `architecture-decision-record`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=否
- **中文作用：** 记录架构决策、理由、后果与复审条件
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to capture an architecture decision, alternatives and tradeoffs in an ADR. Do NOT use for implementing the decision or a general design discussion.
- **适合使用的例子：** 根据仓库真实约定创建一份 Proposed ADR，记录队列选型的候选方案、理由、后果和复审条件，只改架构文档。
- **不应使用的例子：** 决策已经确定，请拆成逐步验证和回滚的代码实施计划。 → 应转给 `safe-change-plan`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=none, web=optional
- **分发：** 插件：`repo-doctor` v0.14.0 / Architecture Decision Record；ChatGPT ZIP：`dist/chatgpt-skills/rd-architecture-decision-record.zip` / RD · Architecture Decision Record（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `requirements-clarification`、`safe-change-plan`、`documentation-sync`、`safe-fix-implementation`

### `configuration-audit` — Configuration Audit

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/configuration-audit/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `read_only`
- **调用标识：** `configuration-audit`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 审计配置来源、优先级、漂移和危险默认值
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to audit configuration sources, overrides, defaults or drift. Do NOT use for applying a known setting change or reviewing application logic.
- **适合使用的例子：** 审计配置来源、覆盖优先级、危险默认值和环境漂移，只报告凭据名称与位置，不显示值或改配置。
- **不应使用的例子：** 请对整个项目做广泛健康检查，包括架构、测试、依赖和配置。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Configuration Audit；ChatGPT ZIP：`dist/chatgpt-skills/rd-configuration-audit.zip` / RD · Configuration Audit（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`change-impact-analysis`、`safe-fix-implementation`

### `session-handoff` — Session Handoff

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/session-handoff/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.3` / `beta` / `safe_edit`
- **调用标识：** `session-handoff`
- **执行配置：** 分类=`explicit-only-candidate`；默认=`standard`；允许隐式调用=否
- **中文作用：** 生成脱敏且可续接的会话交接摘要
- **Canonical 用途与边界（英文）：** Use only when explicitly asked to prepare a continuation brief for another session or developer. Do NOT use for a PR description or routine progress update.
- **适合使用的例子：** 当前会话太长，请生成脱敏交接摘要，让下一个 Agent 可以继续且不重复已完成工作。
- **不应使用的例子：** 请审查当前 diff 是否符合规格并检查实现质量。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=none, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Session Handoff；ChatGPT ZIP：`dist/chatgpt-skills/rd-session-handoff.zip` / RD · Session Handoff（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`documentation-sync`

### `safe-fix-implementation` — Safe Fix Implementation

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/safe-fix-implementation/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.4` / `beta` / `safe_edit`
- **调用标识：** `safe-fix-implementation`
- **执行配置：** 分类=`standard`；默认=`fast`；允许隐式调用=是
- **中文作用：** 只实施一个小而安全、可验证的代码修复
- **Canonical 用途与边界（英文）：** Use when asked to apply and verify one authorized local fix with a known cause or an exact low-risk edit. Do NOT use when diagnosis is still needed or the request adds a feature.
- **适合使用的例子：** 找到原因了，这一行条件写反了，给我修一下。
- **不应使用的例子：** 只复现并分析这个空指针错误的根因，建立证据链，不要修改任何文件。 → 应转给 `bug-root-cause-analysis`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Safe Fix Implementation；ChatGPT ZIP：`dist/chatgpt-skills/rd-safe-fix-implementation.zip` / RD · Safe Fix Implementation（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-change-plan`、`bug-root-cause-analysis`、`safe-code-review`、`safe-test-implementation`、`documentation-sync`、`feature-implementation`、`debug-and-fix`

### `feature-implementation` — Feature Implementation

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/feature-implementation/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.3` / `beta` / `safe_edit`
- **调用标识：** `feature-implementation`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 按已确认规格交付并验证功能切片
- **Canonical 用途与边界（英文）：** Use when asked to implement an agreed feature with clear behavior and acceptance criteria. Do NOT use for an unresolved product decision, a bug fix or a behavior-preserving refactor.
- **适合使用的例子：** 请根据已确认规格交付 CSV 导出功能，逐项完成验收，已授权相关生产代码和配套测试文档。
- **不应使用的例子：** 只修复单文件里已诊断的空值判断，不增加功能。 → 应转给 `safe-fix-implementation`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Feature Implementation；ChatGPT ZIP：`dist/chatgpt-skills/rd-feature-implementation.zip` / RD · Feature Implementation（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-test-implementation`、`safe-fix-implementation`

### `multi-agent-workflow` — Multi-Agent Workflow

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/multi-agent-workflow/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `multi-agent-workflow`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 根据任务选择并协调单 Agent 或多 Agent 执行
- **Canonical 用途与边界（英文）：** Use when asked to delegate repository work or coordinate independently verifiable tasks across agents. Do NOT use for an ordinary single fix or review without a delegation request or independent work.
- **适合使用的例子：** 根据当前任务自动选择单 Agent 或多 Agent，协调已批准的独立模块交付。
- **不应使用的例子：** 请使用 safe-fix-implementation 修复已确认的一行空值错误。 → 应转给 `safe-fix-implementation`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Multi-Agent Workflow；ChatGPT ZIP：`dist/chatgpt-skills/rd-multi-agent-workflow.zip` / RD · Multi-Agent Workflow（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`test-gap-analysis`、`safe-fix-implementation`

### `scan-and-fix` — Scan and Fix

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/scan-and-fix/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `scan-and-fix`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 扫描仓库问题并验证一个范围受限的隔离修复
- **Canonical 用途与边界（英文）：** Use when asked to scan a repository, select a confirmed problem, and fix it in the same run. Do NOT use for a read-only health report, a scan without a repair request, or an already identified bug.
- **适合使用的例子：** 扫下整个项目，挑个问题修一下。
- **不应使用的例子：** 只读检查该仓库的整体健康度，给发现排序，不需要实施。 → 应转给 `project-health-check`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=required, shell=required, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Scan and Fix；ChatGPT ZIP：`dist/chatgpt-skills/rd-scan-and-fix.zip` / RD · Scan and Fix（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`

### `debug-and-fix` — Debug and Fix

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/debug-and-fix/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `debug-and-fix`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 诊断具体故障并完成范围受限的隔离修复
- **Canonical 用途与边界（英文）：** Use when a concrete runtime error or CI failure needs diagnosis, repair, and a regression check in the same request. Do NOT use when the user only reports an error without asking to fix it, or already specifies the exact edit.
- **适合使用的例子：** 一启动就报错，帮我修一下。
- **不应使用的例子：** 这句“报错”翻成英文怎么说？ → 应转给 当前没有匹配的仓库 Skill；停止并说明边界
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=required, shell=required, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Debug and Fix；ChatGPT ZIP：`dist/chatgpt-skills/rd-debug-and-fix.zip` / RD · Debug and Fix（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `bug-root-cause-analysis`、`safe-fix-implementation`

### `review-and-harden` — Review and Harden

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/review-and-harden/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `review-and-harden`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 审查差异、修复确认问题并生成验证证明
- **Canonical 用途与边界（英文）：** Use when asked to review a concrete diff or security boundary and fix confirmed findings in the same run. Do NOT use for a read-only PR review, a review without a fix request, or drafting a PR description.
- **适合使用的例子：** 看看这个 PR，发现问题就改了吧。
- **不应使用的例子：** 看下 PR 就好，不用改。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=required, shell=required, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Review and Harden；ChatGPT ZIP：`dist/chatgpt-skills/rd-review-and-harden.zip` / RD · Review and Harden（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`pr-preparation`

### `pr-preparation` — PR Preparation

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/pr-preparation/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `tool_execution`
- **调用标识：** `pr-preparation`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 汇总变更证据、自检分支卫生并生成结构化 PR 描述
- **Canonical 用途与边界（英文）：** Use when completed branch changes need a PR description summarizing scope, verification, risks and rollback. Do NOT use for reviewing code, fixing findings or creating the remote PR.
- **适合使用的例子：** 要提 PR 了，帮我写下说明。
- **不应使用的例子：** 只做三轴深度代码审查，帮我找出这个 Diff 里的逻辑和安全漏洞，不要整理 PR 描述。 → 应转给 `safe-code-review`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=required, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / PR Preparation；ChatGPT ZIP：`dist/chatgpt-skills/rd-pr-preparation.zip` / RD · PR Preparation（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `safe-code-review`、`release-readiness-check`、`safe-fix-implementation`、`review-and-harden`

### `safe-refactoring` — Safe Refactoring

- **Canonical 元数据：** `packs/engineering/repo-doctor/skills/safe-refactoring/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `safe-refactoring`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 在测试保护下按小步执行行为等价的安全重构
- **Canonical 用途与边界（英文）：** Use when asked to restructure scoped code while preserving existing behavior and its tests. Do NOT use when the expected behavior changes or the request is to diagnose a bug.
- **适合使用的例子：** 这块代码太绕了，理顺点，功能别变。
- **不应使用的例子：** 只读分析这个模块的架构摩擦并比较可迁移方案，先不要改动任何代码。 → 应转给 `architecture-deepening-analysis`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`repo-doctor` v0.14.0 / Safe Refactoring；ChatGPT ZIP：`dist/chatgpt-skills/rd-safe-refactoring.zip` / RD · Safe Refactoring（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `architecture-deepening-analysis`、`safe-fix-implementation`、`feature-implementation`

## 2. Productivity Toolkit（通用办公与研究生产力工具包）

- **Pack ID：** `productivity.productivity-toolkit`
- **Canonical：** `packs/productivity/productivity-toolkit/pack.yaml`
- **Active Skill：** 5
- **Pack 版本 / 状态：** `0.2.0` / `beta`
- **Canonical Pack 说明：** 面向跨行业场景的公开安全生产力技能包，覆盖报告、研究简报、会议行动项、演示大纲和内容一致性。
- **实际 active 清单：** `report-writer`、`research-brief`、`meeting-notes-to-actions`、`presentation-outline`、`content-consistency-check`

### `report-writer` — Report Writer

- **Canonical 元数据：** `packs/productivity/productivity-toolkit/skills/report-writer/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.0` / `beta` / `safe_edit`
- **调用标识：** `report-writer`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 撰写结构清晰、证据边界明确的报告
- **Canonical 用途与边界（英文）：** Use when supplied notes or evidence need to become a structured report for a specific audience. Do NOT use when the main task is finding sources or outlining slides.
- **适合使用的例子：** 根据这些已经提供的访谈和数据撰写结构化报告，区分事实、推断和未知。
- **不应使用的例子：** 请先联网搜集当前官方资料、交叉验证冲突并制作研究简报。 → 应转给 `research-brief`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=none, shell=optional, web=none
- **分发：** 插件：`productivity-toolkit` v0.2.0 / Report Writer；ChatGPT ZIP：`dist/chatgpt-skills/pt-report-writer.zip` / PT · Report Writer（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `research-brief`

### `research-brief` — Research Brief

- **Canonical 元数据：** `packs/productivity/productivity-toolkit/skills/research-brief/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `networked`
- **调用标识：** `research-brief`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 定义并完成范围明确的研究简报
- **Canonical 用途与边界（英文）：** Use when a bounded research question needs sources, cross-checks and a brief with remaining uncertainties. Do NOT use when supplied material only needs rewriting as a report.
- **适合使用的例子：** 围绕这个明确问题研究官方和原始来源，记录发布、事件和访问日期并制作简报。
- **不应使用的例子：** 资料已经全部提供，请直接整理成正式五页报告，不需要外部研究。 → 应转给 `report-writer`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=是；允许破坏性操作=否
- **工具需求：** filesystem=read, git=none, shell=none, web=optional
- **分发：** 插件：`productivity-toolkit` v0.2.0 / Research Brief；ChatGPT ZIP：`dist/chatgpt-skills/pt-research-brief.zip` / PT · Research Brief（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `report-writer`、`presentation-outline`

### `meeting-notes-to-actions` — Meeting Notes to Actions

- **Canonical 元数据：** `packs/productivity/productivity-toolkit/skills/meeting-notes-to-actions/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `advisory`
- **调用标识：** `meeting-notes-to-actions`
- **执行配置：** 分类=`lightweight`；默认=`fast`；允许隐式调用=是
- **中文作用：** 把会议记录整理为可执行的行动项
- **Canonical 用途与边界（英文）：** Use when meeting notes or a transcript need decisions, owners, deadlines and open actions extracted. Do NOT use for a project plan without meeting material.
- **适合使用的例子：** 把会议记录整理成摘要、决定和行动项，缺失负责人或日期全部写 TBD。
- **不应使用的例子：** 把已经确认的行动计划写成正式项目报告，而不是提取会议任务。 → 应转给 `report-writer`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=否；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=none, shell=none, web=none
- **分发：** 插件：`productivity-toolkit` v0.2.0 / Meeting Notes to Actions；ChatGPT ZIP：`dist/chatgpt-skills/pt-meeting-notes-to-actions.zip` / PT · Meeting Notes to Actions（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `report-writer`、`research-brief`、`presentation-outline`

### `presentation-outline` — Presentation Outline

- **Canonical 元数据：** `packs/productivity/productivity-toolkit/skills/presentation-outline/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.0` / `beta` / `safe_edit`
- **调用标识：** `presentation-outline`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 为目标受众设计可执行的演示提纲
- **Canonical 用途与边界（英文）：** Use when asked to turn a topic or supplied material into a slide-by-slide presentation outline for an audience. Do NOT use for a prose report or a request limited to slide formatting.
- **适合使用的例子：** 为十五分钟演示设计故事线和逐页大纲，包括每页目的、证据和视觉建议，不生成 PPTX。
- **不应使用的例子：** 根据完整材料撰写带摘要、方法、发现和建议的正式报告。 → 应转给 `report-writer`
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=none, shell=optional, web=none
- **分发：** 插件：`productivity-toolkit` v0.2.0 / Presentation Outline；ChatGPT ZIP：`dist/chatgpt-skills/pt-presentation-outline.zip` / PT · Presentation Outline（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `report-writer`、`research-brief`、`content-consistency-check`

### `content-consistency-check` — Content Consistency Check

- **Canonical 元数据：** `packs/productivity/productivity-toolkit/skills/content-consistency-check/skill.yaml`
- **版本 / 状态 / 风险：** `0.1.1` / `beta` / `tool_execution`
- **调用标识：** `content-consistency-check`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 检查多个材料之间的事实与术语一致性
- **Canonical 用途与边界（英文）：** Use when comparing documents or passages for conflicting figures, dates, terms or conclusions. Do NOT use for fact-finding from scratch or rewriting a single document for style.
- **适合使用的例子：** 对比报告、表格、PDF 和演示中的术语、数字、日期、单位、版本和结论冲突。
- **不应使用的例子：** 整体审查一份文档的论证、结构、语法和完整性，不需要跨文件核对。 → 应转给 当前没有匹配的仓库 Skill；停止并说明边界
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=none, shell=optional, web=none
- **分发：** 插件：`productivity-toolkit` v0.2.0 / Content Consistency Check；ChatGPT ZIP：`dist/chatgpt-skills/pt-content-consistency-check.zip` / PT · Content Consistency Check（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** 无

## 3. Skill Maintainer（Skill 维护工具）

- **Pack ID：** `engineering.skill-maintainer`
- **Canonical：** `packs/engineering/skill-maintainer/pack.yaml`
- **Active Skill：** 2
- **Pack 版本 / 状态：** `0.2.1` / `beta`
- **Canonical Pack 说明：** 面向维护者的公开安全工作流，用于工程化创建 AI Skill，并在发布前审计 Skill、Pack、插件和生成物质量。
- **实际 active 清单：** `skill-authoring`、`skill-quality-audit`

### `skill-authoring` — Skill Authoring

- **Canonical 元数据：** `packs/engineering/skill-maintainer/skills/skill-authoring/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.0` / `beta` / `safe_edit`
- **调用标识：** `skill-authoring`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 按仓库约定设计和编写高质量 Skill
- **Canonical 用途与边界（英文）：** Use when asked to create or update a reusable AI Skill from concrete use cases. Do NOT use for a one-off prompt, ordinary application code or running an existing Skill.
- **适合使用的例子：** 请按这个仓库现有脚手架工程化创建一个双语 AI Skill，包含真实触发例、反例、UI 元数据和跨平台验证。
- **不应使用的例子：** 只帮我把这一封一次性请假邮件润色得更自然，不要创建任何可复用 Skill。 → 应转给 当前没有匹配的仓库 Skill；停止并说明边界
- **声明权限：** 读取文件=是；写入文件=是；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=write, git=optional, shell=optional, web=none
- **分发：** 插件：`skill-maintainer` v0.2.1 / Skill Authoring；ChatGPT ZIP：`dist/chatgpt-skills/sm-skill-authoring.zip` / SM · Skill Authoring（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `documentation-sync`、`safe-fix-implementation`、`report-writer`、`skill-quality-audit`

### `skill-quality-audit` — Skill Quality Audit

- **Canonical 元数据：** `packs/engineering/skill-maintainer/skills/skill-quality-audit/skill.yaml`
- **版本 / 状态 / 风险：** `0.2.0` / `beta` / `tool_execution`
- **调用标识：** `skill-quality-audit`
- **执行配置：** 分类=`standard`；默认=`standard`；允许隐式调用=是
- **中文作用：** 审计 Skill 的触发、边界、权限和输出质量
- **Canonical 用途与边界（英文）：** Use when a maintainer wants a read-only quality review of a Skill or Skill pack before distribution. Do NOT use for reviewing application code or implementing the suggested edits.
- **适合使用的例子：** 发布前只读审计这个结构合法的 AI Skill，并在没有问题时也给出有证据的评分卡和发布建议。
- **不应使用的例子：** 需要创建一个 Skill；如果平台脚手架工具不可用，请明确降级并检查仓库现有脚本，不要伪称已经生成文件。 → 应转给 `skill-authoring`
- **声明权限：** 读取文件=是；写入文件=否；运行 shell=是；访问网络=否；允许破坏性操作=否
- **工具需求：** filesystem=read, git=optional, shell=optional, web=none
- **分发：** 插件：`skill-maintainer` v0.2.1 / Skill Quality Audit；ChatGPT ZIP：`dist/chatgpt-skills/sm-skill-quality-audit.zip` / SM · Skill Quality Audit（ZIP 内不嵌入 version/status，以构建来源和漂移检查证明一致性）
- **Activation contract 相邻 Skill：** `project-health-check`、`safe-code-review`、`test-gap-analysis`、`release-readiness-check`、`security-focused-review`、`safe-fix-implementation`、`skill-authoring`
