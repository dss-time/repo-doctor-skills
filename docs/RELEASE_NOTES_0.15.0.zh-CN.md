# Repo Doctor v0.15.0 稳定版发布说明

[English](RELEASE_NOTES_0.15.0.md)

本次发布为面向 Git 标签 `v0.15.0` 与 npm `latest` 分发标签的稳定版。根据显式授权的 [v0.15.0 一次性维护者豁免说明](releases/RELEASE_WAIVER_0.15.0.md)，全量真模型验证状态记录为 **UNKNOWN**，独立协调验收未完整执行；所有确定性单元测试、静态类型检查（`tsc --noEmit`）、Schema 校验、严格模式 `skills lint` 与 `skills audit`、构建完整性与跨平台 CI 门禁均已通过。

## 核心亮点

- **按文件路径唤醒的仓库免疫病历本（Path-Scoped Repo Scars）**：新增 `.repo-doctor/scars.json`（`src/repo-scars.mjs`）、CLI（`repo-doctor-skills scars add|list|match|remove`）、MCP（`repo_doctor_scars`）与 `PostToolUse` Hook 自动唤醒。仅当 Agent 触及匹配文件时才注入该路径的历史踩坑与不变量，零全局上下文膨胀，并支持 `--shared` 纳入团队 Git 共享。
- **Skills 生态防火墙与上下文税审计器（`skills audit`）**：新增离线 `repo-doctor-skills skills audit [PATH ... | --installed] [--strict] [--json]`（`src/skill-audit.mjs`）、MCP（`repo_doctor_skill_audit`）与 GitHub Action `mode: skills-audit`，检测隐藏 Bidi/Tag Unicode 提示词注入、`curl | sh` 与混淆执行脚本、敏感凭据目录探测、跨库正例意图冲突，以及每轮 frontmatter 上下文 token 税。
- **一键初始化与原生只读 Subagent**：新增 `repo-doctor-skills init [--host auto|claude|cursor|codex] [--shared-scars] [--subagents] [--apply]`（`src/repo-init.mjs`），以不覆盖用户配置的方式预览或合并项目 MCP 配置，并可选生成原生只读 Claude Subagent（`rd-readonly-scanner`、`rd-independent-verifier`）。
- **脏工作区外科手术回迁与防篡改收据**：新增 `repo-doctor-skills workflow apply --id <id> [--apply]`（`applyIsolatedWorkflow`、MCP `repo_doctor_workflow_apply`），在 hunk 级无重叠校验下将隔离区已验证补丁安全回迁至脏主工作区（冲突时回退保存至 `.repo-doctor/patches/<id>.patch`）；`workflow verify` 与 `receipt export` 绑定变更后工作区 SHA-256 `treeDigest`，验证后任何二次改动都会自动将收据降级为 `STALE`（`edited_after_verify`）。
- **核心 7 个 Skill 提纯与分级发布门禁**：为 7 个核心推荐 Skill 补充具体工程反模式锚点、会话级引用去重、Repo Scars 检查与同会话授权切换；在 `tools/release-metadata.mjs` 中新增 `CORE_VERIFIED` 分级真模型发布门禁支持。

另见 [README.zh-CN](../README.zh-CN.md) · [Change Guard 演示](guides/change-guard-demo.zh-CN.md) · [CHANGELOG](../CHANGELOG.md)。
