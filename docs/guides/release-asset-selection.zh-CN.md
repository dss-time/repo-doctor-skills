# Release 资产选择指南

[English](release-asset-selection.md) · [当前 Skill 目录](../SKILL_CATALOG.zh-CN.md)

本指南帮助你选择一个真实发布的 Repo Doctor Skills 资产，避免编造聚合包，也避免混用 ChatGPT 与 Codex 安装路径。请将 `<tag>` 替换为你信任的发布标签（例如 `v0.15.0`）。

## Release 资产清单

每个正式稳定版本发布：

- 39 个带版本的 ChatGPT 单 Skill ZIP：32 个 `rd-*`（Repo Doctor）、5 个 `pt-*`（Productivity Toolkit）、2 个 `sm-*`（Skill Maintainer）；
- `Repo-Doctor-Skills-<tag>-RELEASE_NOTES.md`；
- `Repo-Doctor-Skills-<tag>-RELEASE_MANIFEST.txt`；
- `SHA256SUMS-<tag>.txt`。

仓库不存在“全部 Skills 聚合 ZIP”。

## 选择单 Skill ZIP

文件名同时标识分发族和发布标签：

| 需求 | Release 资产 | Canonical Skill |
|---|---|---|
| 诊断并安全修复失败测试或报错 | `rd-debug-and-fix-<tag>.zip` | `debug-and-fix` |
| 路由工程请求 | `rd-repo-doctor-router-<tag>.zip` | `repo-doctor-router` |
| 仅诊断本地运行时 Bug（只读） | `rd-bug-root-cause-analysis-<tag>.zip` | `bug-root-cause-analysis` |
| 审查代码改动 | `rd-safe-code-review-<tag>.zip` | `safe-code-review` |
| 分析架构摩擦 | `rd-architecture-deepening-analysis-<tag>.zip` | `architecture-deepening-analysis` |
| 撰写证据感知报告 | `pt-report-writer-<tag>.zip` | `report-writer` |
| 整理带来源核验的研究简报 | `pt-research-brief-<tag>.zip` | `research-brief` |
| 从会议纪要提取行动项 | `pt-meeting-notes-to-actions-<tag>.zip` | `meeting-notes-to-actions` |
| 创建演示文稿大纲 | `pt-presentation-outline-<tag>.zip` | `presentation-outline` |
| 检查跨文档数据与术语一致性 | `pt-content-consistency-check-<tag>.zip` | `content-consistency-check` |
| 创建仓库标准 Skill | `sm-skill-authoring-<tag>.zip` | `skill-authoring` |
| 审计 Skill 发布质量 | `sm-skill-quality-audit-<tag>.zip` | `skill-quality-audit` |

其他资产遵循相同命名规则：

- `rd-<repo-doctor-slug>-<tag>.zip`；
- `pt-<productivity-slug>-<tag>.zip`；
- `sm-<skill-maintainer-slug>-<tag>.zip`。

只需要一个个人 ChatGPT Skill 时，通过 ChatGPT Skill 界面上传对应 ZIP。前缀用于避免网页 Skill 库中的名称冲突，不会改变仓库 canonical slug。

## 单 Skill ZIP 与插件的区别

适合使用单 ZIP 的情况：

- 只需要一个 ChatGPT Skill；
- 希望上传面最小；
- 不需要插件级安装或发现。

适合使用插件的情况：

- 需要完整 Pack；
- 需要 Codex 插件发现和 canonical `$skill-name` 调用；
- 希望通过一个固定版本的 marketplace source 升级整个 Pack。

仓库发布 3 个插件：`repo-doctor`、`productivity-toolkit`、`skill-maintainer`。

## ChatGPT ZIP 与 Codex

带版本的 ZIP 是 ChatGPT 上传包。不要把 ZIP 文件名传给 `codex plugin marketplace add`，也不要把“直接导入 ZIP”写成受支持的 Codex 插件安装方式。

Codex 使用仓库已验证的两条路径之一：

1. 从固定 tag 的 marketplace source 安装完整插件；
2. 使用 `npx repo-doctor-skills install --agent codex` 安装（或 checkout 可信 tag 后运行 `npm run build`，从 `dist/codex-en/skills/<slug>/` 使用生成的单 Skill 目录）。

稳定版 marketplace source（以当前稳定版 `v0.15.0` 为例）：

```bash
codex plugin marketplace add dss-time/repo-doctor-skills --ref v0.15.0
```

只用于测试最新 `main` 的开发版 source：

```bash
codex plugin marketplace add dss-time/repo-doctor-skills --ref main
```

当前 Codex CLI 的 Git marketplace source 支持 `--ref`。

<a id="verify-release-metadata"></a>
## 校验 Release Manifest 与 SHA-256

下载所选 ZIP 和正式元数据资产：

```bash
TAG=v0.15.0
gh release download "$TAG" \
  -R dss-time/repo-doctor-skills \
  -p "rd-debug-and-fix-$TAG.zip" \
  -p "Repo-Doctor-Skills-$TAG-RELEASE_MANIFEST.txt" \
  -p "SHA256SUMS-$TAG.txt"
```

`SHA256SUMS-<tag>.txt` 覆盖全部已发布的 Skill ZIP。如果本地只下载了一个 ZIP，可核对对应行：

```bash
expected=$(awk -v f="rd-debug-and-fix-$TAG.zip" '$2 == f { print $1 }' "SHA256SUMS-$TAG.txt")
actual=$(shasum -a 256 "rd-debug-and-fix-$TAG.zip" | awk '{ print $1 }')
test -n "$expected" && test "$expected" = "$actual"
```

完整验证远程 Release：

```bash
npm run release:verify-remote -- --tag "$TAG"
```

验证器会把真实 Release 下载到操作系统临时目录，核对远端资产列表和 GitHub 摘要、Manifest、SHA-256、所有 ZIP、Skill 身份和内容完整性，并拒绝不安全路径、仓库/构建残留和凭证模式；结束后删除临时目录。网络失败返回 `BLOCKED_NETWORK`，绝不伪造 PASS。

## 固定版本、升级与避免冲突

- 稳定使用固定到已发布的 release tag（例如 `v0.15.0`）；只有明确测试开发内容时使用 `main`。
- 升级前记录已安装的插件或单 ZIP，并验证替换资产。
- 通过宿主支持的界面替换同一 Skill 的旧版本，不要长期保留并行副本。
- 除非宿主明确记录优先级且已经核验，否则不要同时安装插件和具有相同 canonical slug 的手工 Codex Skill。
- 不修改 ZIP 内部名称或 canonical slug。ChatGPT 发布名称带 `rd-`、`pt-` 或 `sm-`；Codex 插件调用使用 canonical slug。
- 安装或升级后新建任务，避免复用旧任务的发现快照。
