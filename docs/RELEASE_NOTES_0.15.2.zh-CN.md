# Repo Doctor v0.15.2

[English](RELEASE_NOTES_0.15.2.md)

本次正式稳定版对应 Git 标签 `v0.15.2` 和 npm 的 `latest`，包含 Repo Doctor Pack 0.15.1，三个 Pack 共 39 个 Skill。

## 更新内容

- 10 个能修改文件并执行命令的 Skill 均内置离线 Change Guard 入口。JSON 输出增加内容指纹，便于对比改动前后的仓库状态。
- 工作流在预览及实际回写前重新检查原项目的 HEAD、策略和受保护路径。检查失败时，请先核对隔离工作区中的改动再重试。
- 评测能区分命令执行和文档搜索。模拟改动重叠时会逐字节核对原有草稿。
- 打包发布附件时只接受新目录或空目录，重试时请指定新目录。历史豁免仅适用于当时的发布内容。

## 验证范围

Live-model 验证状态为 **UNKNOWN**，仍待签名评测和独立的协调验收。小样本盲测无法证明触发率达到 95% 或误触发率低于 5%。

[评测说明](TESTING_AND_EVALUATION.zh-CN.md) · [更新日志](../CHANGELOG.md)
