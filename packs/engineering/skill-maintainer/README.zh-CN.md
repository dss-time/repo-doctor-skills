# Skill 维护工具 Pack

Skill Maintainer 提供两个公开安全的维护者工作流：

- `skill-authoring`：通过仓库现有脚手架和构建体系创建或更新一个边界明确的 AI Skill。
- `skill-quality-audit`：对 Skill、Pack、插件或 Skills 仓库执行严格只读、有证据的发布前质量审计。

建议配合仓库内置的零依赖确定性检查命令联合使用：

- `npx repo-doctor-skills skills lint [PATH ...] --strict`：校验 Frontmatter Schema、行数/Token 预算、反向排他路由边界与未声明副作用。
- `npx repo-doctor-skills skills audit [PATH ... | --installed] --strict`：针对第三方或本机已安装 Skills 执行供应链安全防火墙扫描（隐藏 Unicode 注入、`curl | sh` 及 Base64 混淆脚本、敏感主机密钥路径访问）、跨库路由冲突矩阵与每轮固定上下文 Token 税核算。

本 Pack 明确区分确定性验证与模型判断，不包含私有实现、客户信息、凭据或受限业务逻辑。
