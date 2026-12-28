# Repo Doctor v0.15.1 补丁发布说明

[English](RELEASE_NOTES_0.15.1.md)

本次发布为面向 Git 标签 `v0.15.1` 与 npm `latest` 的补丁版本，聚焦供应链信任基础建设、OIDC 来源证明自动发版、OpenSSF Scorecard 集成与首屏文档升级。因未改动任何 Skill 规则正文，根据显式授权的 [v0.15.1 一次性维护者豁免说明](releases/RELEASE_WAIVER_0.15.1.md)，全量真模型验证状态沿用 **UNKNOWN**；所有确定性单测、类型检查、Schema 校验、严格模式 `skills lint` / `skills audit` 与跨平台 CI 均已通过。

## 核心亮点

- **OIDC 来源证明与全自动 Release 附件发布**：新增 `.github/workflows/release.yml` 与 `tools/prepare-release-assets.mjs`，打标签推送后自动执行完整门禁、生成并验真全部 42 个 GitHub Release 附件（39 个 ZIP + `SHA256SUMS` + `RELEASE_MANIFEST` + `RELEASE_NOTES`），并通过 npm Trusted Publishing 启用 `npm publish --provenance`。
- **OpenSSF Scorecard 与 40 位 Commit SHA 固定**：新增 `.github/workflows/scorecard.yml`；将 `ci.yml`、`action.yml`、`release.yml`、`scorecard.yml` 中所有 Action 固定为 40 位 Commit SHA，并在 `tests/unit/test-ci-workflow.mjs` 中强制校验防回退。
- **安全披露政策与可核验 README 承诺**：更新 `SECURITY.md` 补充 GitHub 私密漏洞报告入口与响应 SLA；重写中英文 README 首屏，新增逐条核实代码后的「安全与隐私承诺」、零风险 `skills audit` 快速体验、OpenSSF Scorecard 与 XERJ 徽章，以及场景分级表。
- **552-Skill 生态审计报告与 Windows CI 提速**：新增匿名 552-Skill 公开生态安全与上下文税体检报告（`docs/reports/2026-12-skills-ecosystem-audit*.md`），并稳定提速 Windows 打包 CLI 测试（`tests/unit/test-npm-tarball.mjs`）。

另见 [README.zh-CN](../README.zh-CN.md) · [SECURITY](../SECURITY.md) · [CHANGELOG](../CHANGELOG.md)。
