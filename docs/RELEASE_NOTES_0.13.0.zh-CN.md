# Repo Doctor v0.13.0 正式稳定版本

[English](RELEASE_NOTES_0.13.0.md)

本版本为正式稳定版（non-prerelease），对应 Git 标签 `v0.13.0` 与 npm `latest`。根据维护者显式授权的 [v0.13.0 一次性发布豁免](releases/RELEASE_WAIVER_0.13.0.md)，全量 Live-model 验证状态记录为 **UNKNOWN**，独立协调验收记录为**未完成**；全部确定性单元测试、静态类型检查（`tsc --noEmit`）、Schema 校验、严格 `skills lint` 自检、确定性构建及跨平台 CI 均强制通过。

## 核心亮点

- **受控隔离修复与宿主 Hook 闭环**：提供 `debug-and-fix`、`scan-and-fix`、`review-and-harden` 三大端到端修复工作流与 Codex / Claude Code / Cursor Hook，新增 `hooks update`、`hooks uninstall` 与三档 `--shell-policy strict|verify-and-readonly|advisory`。
- **PR 验证证明与零警告离线体检**：支持导出 Markdown/JSON PR Verification Receipt 与 `skills lint [--strict] [--json]`（官方 37 个 Skill 自检 0 error / 0 warning）。
- **安装生命周期管理**：新增 `install --prune` 清理废弃历史 Skill 与 `uninstall (--skill SLUG | --all)`，并明确默认离线安装即原生包含中英双语触发摘要。
- **生态与工程基础设施升级**：新增零依赖安全 GitHub Action（`action.yml`）、零依赖 stdio MCP Server（`repo-doctor-skills mcp`）、编程式 JS API 与 TypeScript 声明（`src/index.mjs`、`src/index.d.ts`）、纯 Node 确定性 ZIP 打包、统一 `yaml` 解析以及并发 `node --test` 单测体系。

## 破坏性变更

- 移除 `--language bilingual`。默认离线安装即包含英文单源规则与中文触发摘要；`--language zh-CN` 安装完全一致的文件以保持兼容。
- 推荐预设改为以 `debug-and-fix`、`scan-and-fix`、`review-and-harden` 为核心入口（`repo-doctor-router` 仍可单独安装）。

见 [README](../README.zh-CN.md) · [Change Guard 示例](guides/change-guard-demo.zh-CN.md) · [CHANGELOG](../CHANGELOG.md)。
