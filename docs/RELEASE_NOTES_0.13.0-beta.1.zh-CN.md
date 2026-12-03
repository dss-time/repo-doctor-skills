# Repo Doctor v0.13.0-beta.1 发布候选

[English](RELEASE_NOTES_0.13.0-beta.1.md)

本次为预发布，目标 Git 标签为 `v0.13.0-beta.1`，npm dist-tag 为 `beta`。发布后可用 `npm install repo-doctor-skills@beta` 试用。公开稳定基线仍为 `v0.12.0`。全量 Live-model 验证状态为 **UNKNOWN**。协调验收**未完成**。已有试验的简单用例和工作流用例通过，`review-core` 仍处于阻塞状态。本版已获维护者授权，[一次性豁免协调验收门禁](releases/RELEASE_WAIVER_0.13.0-beta.1.md)。

## 不兼容变更

- 安装器已移除 `--language bilingual`。请使用默认安装或 `--language en`。`--language zh-CN` 离线安装同一份英文单源规则，含中文触发摘要，并要求按用户语言回复，无需翻译 API Key。
- 推荐安装集改用 `debug-and-fix`、`scan-and-fix` 和 `review-and-harden`，默认提示 `debug-and-fix`。仍可按需单独安装 `repo-doctor-router`。

## 新增能力

- 将 PR Verification Receipt 导出为 Markdown 或 JSON，记录观察到的变更和验证边界。
- 用 `skills lint` 离线检查 Skill，支持 CI 使用的 JSON 诊断。
- 支持扫描后修复、故障诊断后修复和差异审查后加固。工作流锁定范围，在独立工作树修复，保护已有改动，并验证结果。
- 可为 Codex、Claude Code 和 Cursor 安装 Change Guard Hook，针对宿主支持的事件核对写入范围并导出证明。
- 支持签名增量 Live-model 评测。维护者建立首份签名基线后，后续可以复用兼容的用例证据。

## 维护变更

- 瘦身历史原始评测日志，将历史发布文档移入 [发布归档](releases/)。
- 原 `scripts/` 按职责迁至 `src/`、`tools/`、`evals/runners/` 和 `tests/unit/`。直接调用仓库源码脚本的命令需更新路径。
