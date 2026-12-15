# Repo Doctor 技能包

Repo Doctor 是一个面向存量代码库与脏工作区的公开安全软件工程技能包，覆盖仓库理解、根因诊断、多维审查与范围受限的可验证修复。

共包含 32 个 active 工程 Skills：

- **端到端受控隔离修复**：`debug-and-fix`、`scan-and-fix`、`review-and-harden`
- **故障诊断与变更影响**：`bug-root-cause-analysis`、`ci-failure-diagnosis`、`change-impact-analysis`、`performance-regression-analysis`、`dead-code-verification`、`dependency-upgrade-analysis`
- **通用与专项安全审查**：`safe-code-review`、`security-focused-review`、`api-contract-review`、`database-migration-review`、`configuration-audit`、`project-health-check`、`release-readiness-check`
- **受控实施、重构与测试**：`safe-fix-implementation`、`feature-implementation`、`safe-refactoring`、`safe-test-implementation`、`test-gap-analysis`、`documentation-sync`
- **需求、架构、协同与交付**：`repo-onboarding`、`requirements-clarification`、`safe-change-plan`、`decision-prototype`、`architecture-deepening-analysis`、`architecture-decision-record`、`pr-preparation`、`session-handoff`、`multi-agent-workflow`、`repo-doctor-router`

## 安全边界与硬核运行时联动

- **默认先读后改与同会话无缝衔接**：路由、规划、架构分析、根因诊断、专项审查、PR 准备和发布门禁默认保持只读。`bug-root-cause-analysis` 与 `safe-code-review` 首轮严格只读，当用户在后续对话中明确授权修复已确认问题时，可直接锁定范围平滑转入受控修复与回归验证，无需重开会话。
- **脏工作区影子手术台闭环**：受控修复工作流联动 `workflow isolate`（影子工作树隔离）、绑定文件树 SHA-256 摘要的 `workflow verify`（测试通过后若再改文件会自动将验证回执降级为 `STALE / edited_after_verify`），以及 Hunk 级零重叠无损回填的 `workflow apply`。
- **路径绑定病历本（Repo Scars）**：仅针对当前触及的文件路径按需查询 `.repo-doctor/scars.json`（`scars match`）或在 Hook `PostToolUse` 自动唤醒历史踩坑不变量，日常对话零全局上下文膨胀。
