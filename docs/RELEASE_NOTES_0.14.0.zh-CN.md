# Repo Doctor v0.14.0 正式稳定版本

[English](RELEASE_NOTES_0.14.0.md)

本版本为正式稳定版（non-prerelease），对应 Git 标签 `v0.14.0` 与 npm `latest`。根据维护者显式授权的 [v0.14.0 一次性发布豁免](releases/RELEASE_WAIVER_0.14.0.md)，全量 Live-model 验证状态记录为 **UNKNOWN**，独立协调验收记录为**未完成**；全部确定性单元测试、静态类型检查（`tsc --noEmit`）、Schema 校验、严格 `skills lint` 自检、确定性构建及跨平台 CI 均强制通过。

## 核心亮点

- **活跃 Skill 扩充至 39 个（新增 2 个工程 Skill）**：新增 `pr-preparation`（只读分支卫生检查、验证证明汇总与结构化 PR 描述起草）与 `safe-refactoring`（测试保护下的小步等价安全重构）。
- **大白话口语触发与去术语化输出**：重写全部 39 个 Skill 的 `description` 并补齐日常中文口语触发词（`triggers.zh-CN`）；明确模糊报错/审查/扫描请求的“默认先只读、结尾附一句确认转修复”约定；`fast`/`standard` 日常模式输出去掉内部工作流术语；补全 `repo-doctor-router` 路由表，并在 README 顶部加入口语意图对照表。
- **Claude Code 安装支持与原生防误触发**：`install`、`uninstall` 与 `installations check` 新增 `--agent claude` 支持（兼容 `CLAUDE_CONFIG_DIR` 与 `~/.claude/skills`），并为 `claude-code-en` 构建产物中的 12 个显式 Skill 写入原生 `disable-model-invocation: true`。
- **人类可读状态 CLI 与增强版离线 Linter**：`installations check`、`hooks`、`workflow`、`project`、`task` 默认输出清晰的人类可读摘要（保留 `--json` 给脚本解析）；修复源码环境下 `installations check` 对比路径漂移问题；`skills lint` 新增 `budget.description-short`、`routing.repeated-use-when` 与 `routing.missing-exclusion` 三条路由质量规则（39 个官方 Skill 0 error / 0 warning）。
- **元数据单源化与工程清理**：将 `short_description` / `default_prompt` 收拢回 `skill.yaml` 的 `interface` 字段，抽离 `tools/shared-utils.mjs` 与 `evals/runners/runner-utils.mjs` 消除约 200 行重复工具代码，新增多 Provider 评测适配器（`codex`/`claude`/`gemini`/`agy`），清理废弃脚本与空占位目录。

## 行为与兼容性变更

- **状态类 CLI 默认输出格式变化**：`repo-doctor-skills installations check`、`hooks`、`workflow`、`project`、`task` 不再默认输出裸 JSON，改为输出可读文本摘要；依赖机器解析 `stdout` 的外部脚本请显式传入 `--json`（`workflow verify` 需放在 `--` 之前）。编程式 JS API（`src/index.mjs`）、MCP Server（`repo-doctor-skills mcp`）与 GitHub Action（`action.yml`）不受影响。

见 [README](../README.zh-CN.md) · [Change Guard 示例](guides/change-guard-demo.zh-CN.md) · [CHANGELOG](../CHANGELOG.md)。
