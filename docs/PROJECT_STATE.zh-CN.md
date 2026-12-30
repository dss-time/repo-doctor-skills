# 项目初始化、任务存档与安装诊断

[English](PROJECT_STATE.md)

这些命令已内置于 `repo-doctor-skills` CLI，也可在源码检出目录中通过 `node bin/repo-doctor-skills.mjs` 运行。各 Skill 可继续单独使用，初始化为可选功能。项目、任务和安装诊断命令默认输出简洁摘要（需要机器可读 JSON 时传 `--json`），退出成功表示状态操作执行完成，证据是否有效以返回的 CURRENT、STALE、UNKNOWN 等状态为准。

## 按目标文件识别开发习惯

```sh
node bin/repo-doctor-skills.mjs project conventions --root . --path src/install.mjs --json
```

无需初始化。省略 `--path` 时只查看根目录。指定仓库相对文件路径时，从近到远查找项目说明、格式化与类型配置，根据最近的 package.json 列出已知技术栈、目录与候选验证脚本。命令不加载配置模块、不执行脚本、不保存源码或个人偏好。

每次实时抽样同目录最多 8 个同扩展名的源码文件，单文件上限 64 KiB。每项至少需要两个样本，写法不一致时显示 `mixed`。优先按适用配置和目标文件处理。独立安装的技能在没有 CLI 时可直接查看相邻实现和测试。

`project init --apply` 和 `project refresh --revision N --apply` 会记录常用根目录配置的指纹。旧状态仍可读取，`conventions_tracked: false` 表示需要显式刷新才能跟踪这些配置。子项目和代码样本每次重新读取。

## 项目初始化与复用

```sh
node bin/repo-doctor-skills.mjs project init --root .
node bin/repo-doctor-skills.mjs project init --root . --apply
node bin/repo-doctor-skills.mjs project check --root .
```

第一条仅预览。添加 `--apply` 才创建 `.repo-doctor/project.json`，以及默认忽略本地状态的 `.repo-doctor/.gitignore`。保留已有配置和用户忽略规则，操作系统支持时采用私有 JSON 文件权限。

配置记录包管理器脚本引用、已存在文档位置和相关清单、锁文件、仓库约定的指纹，保存内容不包含脚本正文、环境变量或凭据。CMake、Make、Cargo、Go、Python 等非 Node 清单也会记录指纹，但不猜测执行命令。`environment_safety` 始终为 `unverified`，指纹匹配不能证明命令运行安全。

来源变化后，`project check` 返回 `STALE` 及变化的相对路径。检查当前定义后显式刷新，修订号取前一步实际输出：

```sh
node bin/repo-doctor-skills.mjs project refresh --root . --revision 1
node bin/repo-doctor-skills.mjs project refresh --root . --revision 1 --apply
```

刷新默认预览，写入前在锁内再次检查修订号。状态路径拒绝越界和内部符号链接，项目绑定实际根目录，复制或移动状态后需要显式重新初始化或迁移。配置字段不授予宿主权限。

## 持久化任务与安全续接

```sh
node bin/repo-doctor-skills.mjs task create --root . --id export-fix --goal "修复已批准的导出行为" --acceptance export-correct --skill safe-fix-implementation
node bin/repo-doctor-skills.mjs task list --root .
node bin/repo-doctor-skills.mjs task resume --root . --id export-fix
```

也可用 `--workflow bug-repair` 替换 `--skill` 选择注册工作流。任务存入 `.repo-doctor/tasks/<id>.json`，ID 使用小写字母、数字和连字符。创建和枚举不会执行任务。

宿主完成已授权阶段后，可保存真实 Task Context v2。输入文件仅包含原始 `context` 对象，修订号取当前存档：

```sh
node bin/repo-doctor-skills.mjs task save --root . --id export-fix --input checkpoint.json --revision 1
```

保存前核对身份、结构、注册表兼容性和修订号，保留历史，并从 scope.files 和 evidence 收集依赖指纹。依赖覆盖不足时保持未知。拒绝更新或原子写入失败时保留已有记录，协作进程使用项目锁，修订号也能拦截过期更新。

`task resume` 复用既有协调核心，将 running 阶段恢复为 interrupted，清空旧 next_actions，不恢复宿主授权或可信证据。返回恒包含 `requires_host_revalidation: true`，状态为 `UNKNOWN` 或 `STALE`，不证明完成。注册表变化时返回迁移信息，不恢复上下文。宿主续接前仍须核对实际副作用、当前授权和真实凭据，特别是中断写入不能自动重放。CLI 提供发现入口和可检查存档，跨会话自动唤醒需要宿主接入。

## Change Guard

功能实现、安全修复、安全测试和文档同步 Skills 均内置了 Change Guard 运行时入口。符合授权且确有风险时，在首次相关写入前建立基线。任务 ID、工作树和范围一致且基线仍有效时，后续阶段复用它。有新增写入时刷新交付检查。缺失可信基线或运行时不可用时，明确保留未知，继续人工核对 Git 差异与必要测试。CLI 也可用于诊断。

需要 Node.js 18+ 和 Git。可通过 `npx repo-doctor-skills`（或在源码目录执行 `node bin/repo-doctor-skills.mjs`）运行，`--root` 指向目标工作树的根目录：

```sh
node bin/repo-doctor-skills.mjs change begin --root ../example --id export-fix --scope src/export --scope tests/export
node bin/repo-doctor-skills.mjs change verify --root ../example --id export-fix --json -- node --test tests/export/example.test.mjs
node bin/repo-doctor-skills.mjs change check --root ../example --id export-fix --json
node bin/repo-doctor-skills.mjs change status --root ../example --id export-fix
```

离线入口也支持同样的 `verify` 参数，无需重复运行测试。请将示例换成已审核的测试命令。验证会记录退出码和工作树指纹。测试期间发生变化会返回 `workspace_changed`，测后编辑会使 `check` 返回 `verification.status=stale`。验证失败或过期时命令以非零状态退出。未记录验证时，范围检查不代表测试通过。

`begin` 在目标工作树的 `.repo-doctor/changes/` 写入私有基线。每个 ID 只写入一次，绑定解析后的工作树。状态复用现有的权限、路径、原子写入和锁机制，存储位置必须由 Git 忽略。`check` 将当前工作树和索引与基线比较。`status` 只读取已保存的基线摘要。项目初始化和任务检查点都是可选的。同一任务的检查点和基线可以使用相同 ID，彼此独立。

范围参数接受以斜杠分隔的仓库相对文件或目录前缀。计划重命名时，将原路径和目标路径都纳入范围。省略范围时，报告将范围覆盖标为未知。基线保存能够由文件系统确认的范围和保护路径别名。声明路径穿过符号链接时，该路径标为未知，其他观测仍可报告。可以在已有的 `.repo-doctor/project.json` 中添加以下顶层字段，指定可选的受保护路径。

```json
"change_guard": { "schema_version": 1, "protected_paths": ["infra/production", "config/access.json"] }
```

正常刷新项目配置时会保留该策略。任务中途修改策略时，报告标记策略变化，并检查基线与当前受保护路径的并集。范围和保护设置用于报告，实时操作授权由用户和宿主决定。

`--json` 输出版本为 1 的结构化报告，包括操作状态、发现项、Git 暂存状态变化、路径和覆盖限制。观察到的变更均标注 `origin: "unknown"`。分级如下。

- `info` 表示观察到的变化。
- `warning` 表示已有改动被触及、依赖或敏感配置发生变化，或出现未合并路径。
- `violation` 表示变化超出声明范围或涉及受保护路径。
- `unknown` 表示覆盖不充分，例如未声明范围、HEAD 或分支变化，或路径无法读取指纹。

返回码 0 表示已生成报告，报告可能包含规则越界、Git 信息不可用或缺少基线。返回码 1 表示参数或本地状态有误。`--json` 模式下，命令错误以结构化形式写到 stderr。审查标记路径的实际 diff。Change Guard 保留项目文件和索引原状。

基线记录 HEAD、分支、Git 可见的已有改动、相关 Git 元数据和有界指纹。状态不保存源码正文、环境变量，也不保存识别为敏感路径的内容或指纹。覆盖取决于 Git 的可见范围、文件模式与重命名检测，以及两次观测的一致性。忽略规则、assume-unchanged 或 skip-worktree 标志、子模块内部改动、Git 看不到的执行权限，以及观测间被覆盖的修改都可能造成遗漏。如果 Git 将未暂存的重命名报告为删除和新增，报告会保留这两条记录。外部 Git 过滤器会被禁用，可能影响 Git 对比，报告会标记未知。大文件、不安全路径和特殊文件会跳过指纹。非 Git 项目和不稳定观测返回未知。每次编辑前仍需复核目标内容，并使用宿主已有的冲突检查。

## 安装来源与升级诊断

自带安装器将本次选中 Skill 的记录放在目标旁，例如名为 `skills` 的目标对应 `.repo-doctor-skills.json`，Skills 目录内部继续只包含 Skill 子目录。记录来源、包版本、语言和内容指纹，保留未选中条目。安装器仅自动更新、清理或卸载有安装记录且内容摘要匹配的技能。未登记的同名目录会阻止整批安装，即使内容相同也不会自动认领。已登记的本地修改默认保留。确认要更新时，可对指定技能使用 `install --skill <slug> --force`，原目录会备份到安装目录旁，命令会显示备份位置。清理和卸载会跳过已修改、未登记及无法核验的目录。清单提交失败会尝试回滚整批变更。

```sh
node bin/repo-doctor-skills.mjs installations check --target-dir .agents/skills
```

可重复 `--target-dir` 检查多个明确位置。省略时只读检查项目与用户常规 `.agents/skills`、`.codex/skills` 位置，全程不写入、不联网。插件缓存或自定义布局需要显式提供实际 Skill 目录。报告包括：

- 有记录安装的原始内容、用户修改及缺失状态。
- 没有有效清单的未知来源，包括第三方安装器复制的内容。
- 不同位置的重复名称及内容相同、不同或未验证。
- 两个合并入口和六个已移除办公 Skill 的迁移提示。
- 无效清单、不安全链接和未验证内容，不据此认领所有权。

清单是本地记录，不能证明加密来源。诊断不删除、认领或覆盖未知安装。处理迁移提示前核对自定义内容与安装方式，外部安装器及插件更新器也不会自动写入本 CLI 的清单。

## 失败与验证

锁占用时明确报错，不自动删除旧锁。中断后先核对原进程和状态，再由用户处理已确认废弃的锁。文件写入使用临时普通文件、原子重命名、协作锁和修订号；不遵守锁的外部编辑器仍需宿主核对冲突。

`npm run test:state` 验证状态和 CLI，`npm run test:ux` 验证安装回滚，安装包测试覆盖相同公开命令及自包含运行数据。这些命令不执行存储的验证脚本，不安装项目依赖，不迁移数据或访问生产。
