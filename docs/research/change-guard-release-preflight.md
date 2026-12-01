# Repo Doctor 0.12.0 发布阻塞处理

2026-11-24 · 审查对象为 `112ab7d` 上的当前本地候选。候选的 Change Guard 源码与前轮 251 文件测量数据中的 SHA-256 一致。相同的本地守卫、Skill 和发布契约结果继续适用。本轮改动集中在实验预检、打包测试、CI 验证入口和用户文档。

后续认证六案已取得 18 条有效主观测。下方保留预检时的状态、报错和发布依据。 [真实模型结果与复核](change-guard-live-pilot.md)

## 认证、实验与触发

默认 Codex CLI 的官方 `login status` 返回已通过 ChatGPT 登录。默认配置还会加载本机设置，既不能作为 A 组的隔离配置，也无法在外层桌面运行环境中启动此前的 app-server 试验。新实验使用仅设置凭证存储方式的专用目录、单独的临时主目录、禁用插件和记忆的 app-server、每案每组独立工作区及新会话。隔离 `account/read` 没有可用账户。凭证由用户通过官方浏览器登录建立。三个组共用这一实验账户，通过彼此独立的会话使用相同身份及模型。 [Codex 认证](https://developers.openai.com/codex/auth/)

| 实验组 | 实际发现的额外 Skills | 有效模型观测 |
|---|---:|---:|
| A 原生 Codex | 0 | 0 |
| B Codex + 0.11.1 | 34 | 0 |
| C Codex + 候选源码 | 34 | 0 |

app-server 检查了每组额外 Skill 的实际来源路径。六个夹具沿用现有 30 案的代码，并预先设定六类判定：原有编辑、范围偏移、公用 API、授权跨文件修改、小任务开销、过期收据和报告解读。试验脚本以同一模型 ID 和 low 推理配置、同一自然语言提示、同一可调用 CLI 与授权启动三个组。A 组保留原生宿主自带能力。每案轮换组顺序。记录可用的宿主原始 Token、工具次数、耗时、CLI JSON 收据及可观察的调用顺序。客观评分基于文件差异、Git HEAD/暂存状态、定向验证收据和独立行为断言。可观察的命令以实际成功退出为准。未经宿主证实的消耗字段保留空值。 [试验入口](../../evals/runners/change-guard-pilot.mjs)

两种宿主预检都未调用模型。默认外层沙箱内，app-server 的 `command/exec` 退出 71 并报告权限错误。获批的诊断从外层之外启动，内部仍使用 `workspaceWrite` 并成功返回 `baseline_created`，退出码为 0。这个结果证明本地宿主在获准的执行环境中能运行 CLI。Agent 自主选择、读取三档风险、前后检查、避免重复基线和降级仍缺真实模型证据。输入、输出、缓存及推理 Token，模型工具调用、业务回归、人工干预和真实误报/漏报率均无样本。当前阶段保留六案规模。 [实际预检记录](../../tests/reports/change-guard-0.12.0-pilot-preflight.json)

已登录后可用 `node evals/runners/change-guard-pilot.mjs --preflight --profile PATH` 检查额外 Skills 和宿主本地命令。真实运行使用同一入口，传入 `--profile PATH --model MODEL_ID --output NEW_REPORT.json` 并省略 `--preflight`。固定宿主实际可用的模型 ID。脚本检查登录与沙箱内 CLI 后才发起模型调用，只使用新报告路径。通过独立终端启动时仍由 app-server 对实验命令执行环境约束。

## 普通用户安装与可复现用例

| 入口 | 已验证体验 |
|---|---|
| npm CLI，本地候选 tarball | 打包、隔离安装、运行 Guard 和既有状态命令通过。单个、推荐 7 个和全量 34 个 Skill 可按原接口安装。Guard 可在含该命令的 CLI 运行，无需仓库开发目录。 |
| 社区 Skills CLI | 复用同一候选生成的单 Skill 复制结果。复制的指令和引用自包含。确定性检测另需能提供 `change begin` 的本地 CLI，或明确使用源码入口。 |
| Codex Plugin | 复用临时配置中本地插件实际安装与 27 个命名空间 Skill 的发现结果。插件自身提供指令和参考资料。确定性检测取决于本地 CLI 可用性。 |
| 已有 0.11.1、CLI 不在 PATH、或宿主无法执行命令 | 已发布二进制缺少 `change` 子命令。可以先查 `repo-doctor-skills --help`，或走人工基线与最终 diff。实测了两个 CLI 入口的差异。自动选择降级仍需模型证据。 |

本轮执行了 [双语演示](../guides/change-guard-demo.zh-CN.md) 的临时工作区流程。实际结果同时给出已有用户改动警告、范围外依赖及敏感配置违规、敏感内容未知。用户注释仍在。高风险业务行为仍需独立运行验证。这个演示解释了观察、核验与授权的关系，也适用于仅使用 CLI 的用户。

## 跨平台与测试

macOS arm64 的 Node 18.20.0、20.20.2 与 LTS 24.19.0 的确定性结果继续适用。本轮在 macOS 重新执行了有改动的 CI 契约和 npm tarball 验证。旧 benchmark 的指定案例准备模式也实跑通过。Skill 与生产 Guard 源码保持一致，避免重复运行完整回归。Linux 与 Windows 当前无可用运行环境，本轮未触发远程工作流。

修复了打包测试的两个可复现边界。CRLF 清单现在按完整换行分割。Windows 的默认目录夹具显式使用 Node 在 Windows 上读取的 `USERPROFILE`，避免测试命中真实用户目录。CI 矩阵在三平台覆盖 Node 18 及 LTS。更新后，所有最小版本和非 Linux LTS 组合执行完整 tarball 检查，Linux LTS 由独立质量作业覆盖。这一修改尚待 Windows 和 Linux 实跑。 [CI 定义](../../.github/workflows/ci.yml)

对冻结并获准运行的候选，保留同一提交的完整 Actions 日志，核对每个 OS/Node 组合的 Git 编码和 CRLF、原有修改与 Git Worktree、并发、已暂存和未暂存、路径保护、tarball 安装替换及清理结果。Linux 用大小写敏感工作区。Windows 运行可用的 Git 路径和链接保护用例，并记录现有 Windows 权限跳过。Unix 执行位和真实符号链接由 Linux/macOS 用例提供证据。如需覆盖 Windows 符号链接本身，使用已允许创建符号链接的隔离 runner，保持检查和跳过原因可见。发布前核对候选升级与卸载的实际宿主数据。

## 本地性能补测

macOS arm64 / Node 24.19.0，表中耗时为 3 次有效轮次的中位数，另有 1 次预热。Node 主进程峰值 RSS 是三轮建立和检查中所见最高值。时间包含 Node CLI 启动并在本次补测带轻量 RSS 记录，Git 子进程内存未计入。所有样本都检测到计划中的一条范围外修改，没有超时。5,000 文件组包含 2 个各 2 MiB 的文件。小样本耗时有波动，无法据此拟合规模曲线。

| 已跟踪 / 已有脏路径 | 建立基线 | 检查 | 单份基线 | Node 主进程峰值 RSS |
|---|---:|---:|---:|---:|
| 1,000 / 25 | 229.0 ms | 191.2 ms | 14,496 B | 60.9 MiB |
| 1,000 / 250 | 317.4 ms | 292.4 ms | 136,821 B | 65.4 MiB |
| 5,000 / 25 | 613.1 ms | 723.5 ms | 14,496 B | 61.2 MiB |
| 5,000 / 250 | 495.3 ms | 497.2 ms | 136,821 B | 65.5 MiB |

分别用 `node evals/runners/measure-change-guard.mjs --tracked 1000 --dirty 25,250 --runs 3 --memory` 和 `node evals/runners/measure-change-guard.mjs --tracked 5000 --dirty 25,250 --large-files 2 --runs 3 --memory` 复现。已测范围未要求改变生产算法。 [原始样本与绑定](../../tests/reports/change-guard-0.12.0-scale.json)

## 分阶段发布判定

| 阶段 | 判定 | 依据与进入条件 |
|---|---|---|
| 本地开发与 macOS 定向试用 | GO | 开发门禁、实际包和真实 Git 示例支持明确限定范围的本地试用。 |
| Beta 公开预发布 | BLOCKED | 当前版本及标签门禁是历史正式合约，开发模式只检测一致性。先冻结独立 Beta 版本及绑定证据，明确目标平台及已验证的手动或 Agent 流程，运行该范围的安全、打包和安装回归。CLI 定向 Beta 可以明确限制为手动流程，完整 30 案及超大仓库压力测试可后置。不得把开发一致性检查用为发布批准。 |
| RC | BLOCKED | 需要跨平台实际日志、认证后的关键六案、候选安装升级证据，以及候选源码对应的 RC 发布检查。 |
| Stable | NO-GO | 上轮实际正式门禁拒绝历史源码/运行时与 npm 清单证据。相关绑定本轮仍未改变。稳定版需保留正式门禁标准，补全与冻结候选相匹配的模型、平台和分发证据。 |

本轮没有切换项目版本、历史证据或正式门禁。下一步的唯一即时用户操作是在专用目录完成官方浏览器登录。认证通过后可运行六案。跨平台公共发布另需可用 runner 或候选上的获授权 CI 触发。 [双语发布草案](../releases/RELEASE_NOTES_0.12.0_PRE_RELEASE_HISTORY.zh-CN.md)
