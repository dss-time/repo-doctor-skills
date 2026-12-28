# Agent Skills 生态离线安全与上下文税体检报告（2026 年 12 月）

[English](2026-12-skills-ecosystem-audit.md)

本报告使用 `npx repo-doctor-skills skills audit --json`（`v0.15.0`），对 **7 个公开高星 Agent Skills 仓库（共 552 个 Skill）** 进行了离线、只读静态审计。所有受测仓库均做匿名汇总；安全类静态命中结果均经过人工复核，明确区分真实运维/供应链卫生风险与文档示例误报。

## 核心数据汇总

| 指标 | 实测结果 | 结论 |
| --- | --- | --- |
| 扫描范围 | **7 个公开仓库 / 552 个 Skill** | 覆盖单点 Skill、工程技能包与大型社区合集 |
| 每轮常驻加载（`implicit`）比例 | **548 / 552（99.3%）** | 仅 **4 个 Skill（0.7%）** 显式声明了 `disable-model-invocation: true` |
| 每轮常驻 Frontmatter 上下文税 | 合计 **~39,499 tokens/轮**（平均 **~71.6 tok/Skill**） | **2/7（28.6%）** 单个仓库即突破 4,500 tok/轮预算，最高达 **~27,039** 与 **~8,454 tok/轮** |
| Skill 正文总规模 | 合计 **~113 万 tokens**（平均 **~2,056 tok/Skill**） | 正文按需加载，但冗长 description 会在用户发消息前就持续消耗每轮上下文 |
| 同名冲突（`routing.duplicate-name`） | **30 处**（分布于 3 个仓库） | 整包安装时容易发生静默覆盖或路由歧义 |
| 过度贪婪触发（`routing.greedy-catch-all`） | **2 个 Skill** | 宽泛触发描述会抢占窄领域 Skill 的路由 |

## 安全与供应链信号（静态扫描 + 人工复核）

| 规则 ID | 静态命中数 | 人工复核结论 |
| --- | --- | --- |
| `security.embedded-credential` | 229 | 绝大多数为示例代码、配置模板与安全审计样例，但仍建议在加载前检查是否混入真实密钥 |
| `security.sensitive-host-path` | 9 | 提及 `~/.ssh`、`~/.aws` 等敏感凭据目录且附近缺少明确禁止访问声明 |
| `security.prompt-override` | 6 | 主要来自安全扫描器与提示词工程类 Skill 中引用的注入示例（非恶意，但提示需隔离示例文本） |
| `security.pipe-to-shell` | 4 | 运维/部署参考文档中出现远程脚本直接管道执行（`curl \| sh`），虽非恶意后门，但属于典型供应链卫生风险 |
| `security.hidden-unicode` | 2 | 国际化伪本地化脚本中用于测试 RTL 的双向控制字符（已核实非隐写攻击） |

在本次高星样本中**未发现确认的恶意后门**；对日常开发者而言，混装热门 Skill 合集最真实、最高频的痛点是**每轮动辄数千到数万 Token 的常驻上下文税**、**同名 Skill 静默冲突**，以及**未经核验的 `curl | sh` 与凭据路径指令**。

## 一键体检你本机已安装的 Skills

全程只读、离线运行，不修改任何仓库文件：

```bash
npx repo-doctor-skills skills audit --installed
```

也可以在 CI 中接入 Repo Doctor GitHub Action（`mode: skills-audit`、`strict: "true"`）。详见 [README.zh-CN](../../README.zh-CN.md) 与 [SECURITY.md](../../SECURITY.md)。
