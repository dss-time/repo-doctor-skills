# 版本与生命周期策略

[English](VERSIONING.md)

Repo Doctor Skills 将**项目发布版本**、**组件版本**和**成熟度状态**分开管理。两个位置恰好出现相同数字，并不表示它们共用同一生命周期。

本文档只定义长期有效的版本治理策略。当前发布快照请直接查看权威来源：

- 当前项目版本与发布通道：[package.json](../package.json) 与 [CHANGELOG.md](../CHANGELOG.md)。
- 当前 Pack、插件与 Skill 版本、数量和成熟度：[Skill 目录](SKILL_CATALOG.zh-CN.md) 与 `packs/` 下的规范清单。
- 各版本评测证据、晋升记录与豁免说明：[历史发布归档](releases/)。

## 1. 项目发布版本

项目发布版本描述整个仓库级发布。`package.json` 是权威元数据；Git tag、GitHub Release、`CHANGELOG.md` 正式版本段和发布说明必须保持一致。

每次发布必须满足：

- 使用 `v<项目版本>` 作为 tag 格式；
- 保证 tag、GitHub Release 名称、`package.json` 版本、`CHANGELOG.md` 标题和发布说明一致；
- 仅在外部发布动作实际成功后，才记为“已发布”。

### 晋升与文档补丁的证据复用规则

- **等价晋升**（如将 beta 候选版本晋升为稳定版）：只有在门禁验证 `packs/` 与 `skills/` 内容、安装器与 CLI 字节、除版本号外的包元数据以及原证据摘要完全一致时，才允许保留原版本复用源候选评测报告。
- **相邻文档补丁**：在满足同等字节级一致校验的前提下，可复用未变动的运行时与源码绑定证据。只要 Skill 正文、运行时代码或安装器字节发生变化，就必须重新评测。

## 2. 组件版本

Pack、插件和 Skill 独立于项目发布版本演进：

- Pack 版本描述该 Pack 的公开组件契约；
- 由 Pack 生成的插件必须与对应 Pack 使用完全相同的版本；
- Skill 版本描述该 Skill 自身的契约（`skill.yaml`），不要求与 Pack 版本一致；
- 项目发布可以包含未发生契约变更的组件，而无需提升其组件版本；
- marketplace 条目继承插件 manifest 版本，ChatGPT ZIP 当前不设独立内嵌版本字段。

不要把所有组件版本机械替换为项目版本。只有组件自身契约变化时才更新其版本，并从 `packs/` 重新生成插件、目录和各平台产物。

## 3. 成熟度状态

成熟度状态独立于上述两层版本：

- `draft`：尚未完成或处于维护者审查阶段；除非本地 active-status 规则允许，否则不计入公开发布数量。
- `beta`：已通过仓库契约验证并可用于真实任务，但仍在积累广泛公开使用或 Live-model 路由证据，暂不标记为 `stable`。Beta 不等于不可用。
- `stable`：具备兼容性与真实使用证据支持的成熟公开接口。Stable 不等于零缺陷或零风险。
- `deprecated`：仅为兼容保留，不进入新的 active 路由。

Pack 的成熟度不得高于其包含的最低成熟度 active Skill。模板 Pack 和模板 Skill 始终保持 `draft`，不计入 active 数量，也不生成插件或独立 ZIP。项目发布通道晋升为 `stable` 不会自动提升组件成熟度。

## 4. Semantic Versioning 决策

在对应版本层独立遵循 [Semantic Versioning](https://semver.org/)：

- **patch**：向后兼容的缺陷修复或纯文档补丁，不新增公开能力；
- **minor**：向后兼容地新增 Skill、Pack、平台产物、CLI 选项或用户能力；
- **major**：公开调用名、Schema、Pack 格式或组件契约发生不兼容变更。

Repo Doctor Skills 当前仍处于 1.0 之前。迈入 `1.0.0` 必须作为明确的产品决策。

## 5. 发布检查

正式发布前必须逐项确认：

1. `package.json`、计划使用的 tag、发布说明和 `CHANGELOG.md` 中的项目版本一致。
2. 每个 Pack 版本与对应生成插件 manifest 一致。
3. Skill 版本符合 SemVer，且仅随自身契约变化。
4. Pack 与 Skill 的成熟度决策有证据支撑；模板与 `deprecated` 内容已从 active 分发中排除。
5. Catalog、插件、平台产物和 ChatGPT ZIP 均从 `packs/` 确定性重新生成。
6. 校验脚本、单元测试、文档检查和重复构建一致性检查全部通过。
7. 发布、commit、push 和 tag 始终是需要单独明确授权的动作。

## 6. 历史版本记录与不可变标签例外

历史 Git tag 一律不可变，不删除、不移动、不重建：

- **`v0.0.1` 标签例外（`0.1.0` 基线）**：2026-07-09 发布的 GitHub Release 使用了 `v0.0.1` tag，而 `package.json`、Pack/Skill 元数据与发布说明将项目内容标识为 `0.1.0`（当时 Repo Doctor 插件已使用独立组件版本 `0.2.0`）。历史规划以 `0.1.0` 为项目基线，同时原样保留 `v0.0.1` tag。
- **早期不可变标签**：`v0.2.0`、`v0.3.0-rc.1`、`v0.3.0`、`v0.4.0` 与 `v0.4.1` 均为不可变历史里程碑。
- **`v0.5.0` / `v0.5.1` 隔离构建修复**：不可变 `v0.5.0` tag 在 clean-checkout CI 中暴露出 build-integrity 测试对被忽略 `dist/` 产物的依赖，因此未为 `v0.5.0` 创建 GitHub Release；`v0.5.1` 保持相同 Skill 行为并补齐测试隔离修复。
- **公开 CLI 与分发里程碑**：`0.6.0` 引入公开 npm CLI 与 Recommended/Full preset；`0.6.1` 修复 `skills.sh` YAML 兼容性与分发一致性。后续版本的详细记录统一保存在 [docs/releases/](releases/)。
