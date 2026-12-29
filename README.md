# Agent Policy Lab

**v0.2 · Persistent**　让宿主根据验收结果决定何时交付、何时继续、何时回退。

[中文实验报告](results/README.md) · [DeepSeek 快速开始](docs/quickstart.zh.md) · [移植到自己的 Harness](docs/host-interface.zh.md) · [English guide](docs/guide.en.md)

Agent Policy Lab is an open-source controller and a reproducible test bench for deciding when an agent should stop or repair its work. DeepSeek Harness is the first live integration. The core also works with other hosts and non-code artifacts.

## 一分钟体验

只需要 Node.js 22 以上。在仓库根目录执行，不联网、不用密钥。

```sh
node examples/portable.mjs
node examples/portable.mjs --regress
node --test
```

第一个示例修正一份 JSON 发票汇总，两轮后交付 2 笔、425 分。第二个示例在修正总额时改错了币种，控制器保留上一版，返回 `rollback`。这两个示例使用固定修订器。真实模型试验另有完整记录。

## 接入 DeepSeek Harness

```sh
node persist.mjs check examples/goal.json
```

这一步只在隔离环境检查 Python 首稿，预期通过 2/4 项。需要 Python、Linux 或 WSL 和 Bubblewrap。安装与权限详见[快速开始](docs/quickstart.zh.md)。

已配置兼容的 DSH 0.2.2-rc.1 和环境变量 `DEEPSEEK_API_KEY` 后，可以试一次真实修订。**以下 live 命令可能产生 API 费用。** 每次使用新的私有运行目录。先确认任务和诊断可以发送给模型。

```sh
node persist.mjs live examples/goal.json runs/first
node persist.mjs status runs/first
```

在运行目录创建 `PAUSE` 可在检查点暂停。删除暂停标记后执行 `node persist.mjs resume-live examples/goal.json runs/first`。恢复继承原截止时间，使用已确认回执，拒绝重发状态不明的请求。目标变更请提高版本并使用新目录。

## 一次真实对照

我们用 deepseek-flash 在 8 道单文件 Python 任务上比较 S 首稿交付、R 每题自主复查、V 先验收再按需修订。相同首稿配对，独立终评在全部候选封存后执行。单 Agent，另一个多 Agent 研究方向不参与此轮。

| 条件 | S 满分 | R 满分 | V 满分 | R → V 累计用时 |
|---|---:|---:|---:|---:|
| 原始试验，每次最多 6,144 输出 tokens | 4/8 | 4/8 | 4/8 | 147.35 → 129.62 秒 |
| 同题补充，每次最多 32,768 | 8/8 | 8/8 | 8/8 | 245.49 → 196.03 秒 |
| 同题人工植错，每题修订一次 | 0/8 | 8/8 | 8/8 | 108.56 → 67.85 秒 |

原始批次有四题没有交出可修订文件。提高上限后，首稿八题全对，V 仅增加 2.64 秒检查时间，和 R 相比省去 8 次模型请求。人工植错时两条路径都修好 8/8。**本次看到的是复查开销下降。相对自主复查，正确率优势仍未得到验证。** 三组沿用同一批题，每种条件只运行一次。

一个更值得复用的例子是 [SQLite 反例](docs/counterexample.zh.md)。原有 22 项检查全对的成品，在中间求和超过整数范围时会报错。提高检查集版本，反馈一个反例并只修订一次，另 5 个新边界用例从 2/5 提升到 5/5。该事后案例不计入原成绩。

[逐题记录](results/pairs.csv) · [原始登记](docs/persistent-02.zh.md) · [预算补充](docs/persistent-02b.zh.md) · [植错登记](docs/persistent-02c.zh.md) · [评分和复算](pilot/README.md)

运行 `node pilot/viewer.mjs` 从公开数据生成 `runs/persistent-v0.2.html`。用浏览器直接打开，可切换批次、时间、估算费用和输出量，点选单题查看各项检查。报告不连接模型。要另存一份，可把新文件路径传给命令。

## 不调用模型，核对已发布的结果

前两条需要宿主 Python 3.9 以上及标准库。完整重放还需要上述隔离运行环境。复算会执行保存的候选程序，仅在已检查且合适的隔离环境中运行。

```sh
python -B -X utf8 test/test_references.py
node pilot/verify.mjs
npm run replay
```

不方便使用 npm 时，依次运行 `node pilot/verify.mjs --replay`、`node pilot/probe.mjs replay results/probe`、`node pilot/resume.mjs`、`node pilot/pairs.mjs` 即可。研究账本只公开合成任务、可见答案、摘要、用量和检查结果。请勿上传实际运行目录。

## 代码与研究边界

| 模块 | 可以复用的部分 |
|---|---|
| [决策器](src/persistent.mjs) | 对同一版目标和检查集核验证据。失败才派工，严格改善才接纳。暂停、取消、超时和过期结果分开处理 |
| [JSON 文件宿主](src/goal-file.mjs) | 持久化、锁、预算、回执复用、候选另存与状态查询 |
| [DSH 适配](adapters/dsh/README.md) | 独立 SDK 会话、插件回执与工具限制。保留可选的 update_goal 守卫。不会修改日常使用的 DSH Web 配置 |
| [试验台](pilot/README.md) | 题面、参考实现、匿名终评、逐题统计、封存摘要及离线重放 |

本版需要宿主提供一份可检查的候选。没有首稿、等待外部事件、跨进程唤醒及真实发布仍由宿主处理。单文件检查器面向受控任务，不能作为任意不可信程序的生产隔离服务。

[四阶段研究计划](docs/research-plan.zh.md) · [最初的八道出题卡](docs/pilot-cards.zh.md) · [v0.1 教学样例与直接 API](docs/v01.zh.md) · [贡献说明](CONTRIBUTING.md) · [MIT 许可](LICENSE)
