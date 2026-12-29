# Agent Policy Lab

**v0.2 · Persistent**　[用自己的任务试运行](docs/quickstart.zh.md) · [预先登记的 8 题对照](docs/persistent-02.zh.md) · [输出上限敏感性分析](docs/persistent-02b.zh.md)

使用独立的 DeepSeek Harness SDK 会话比较首次交付、自主复查和验收驱动的续跑。真实试验与下面的离线教学样例分开记录。

**v0.1 · 本地研究原型**　一个问题贯穿四阶段。当 Agent 准备交付时，我们能否根据当时看得到的证据，决定谁来接手、要不要继续，以及怎样验证下一版决策确实更好？

[四阶段实验设计](docs/research-plan.zh.md) · [八道新题的出题卡](docs/pilot-cards.zh.md) · [预试排程 CSV](docs/pilot.csv) · [DSH 接入](adapters/dsh/README.md) · [六道微任务](tasks/README.md)

## 一分钟跑通

在解压后的项目根目录使用 Node.js 22 或更高版本。常规离线流程使用 Node 内置模块，无需安装 npm 依赖、配置密钥或启动 DSH。

```sh
node --test
node cli.mjs demo --out runs/demo
node cli.mjs report --out runs/demo
node plan.mjs
```

每次新运行使用空闲的新目录名。省略 demo 的 `--out` 会自动命名。运行器按请求保存 `batch.json`，完整封存后生成 `report.json`。同一批次可以离线重算，报告中的计时会随环境变化。

**应看到的现象。** 六道题在两个协作方式下各有 S、R、V 三份结果，共 36 条。脚本适配器一共被调用 44 次。每种协作方式的 R 都会救回 2 题、改坏 2 题，净变化为零。这些结果由固定样例设计产生。P 的两份答案也由脚本填充。脚本不测智力、速度或真实协作收益。

## 读懂输出

| 位置 | 含义 |
|---|---|
| `batch.trials[].steps` | 每次模型请求的角色、用量、结果和错误。先记录调用意图，再写回结果 |
| `batch.trials[].results` | S 首版、R 自主复查版、V 按证据修订版。各有摘要、用时、停止原因 |
| `report.actual` | 整批实际发起或预留的调用数，共享首段只算一次。未确认的请求另计缺失 |
| `report.groups` | 按团队和分支汇总。每个部署方案都含自己的首段，禁止把组间消耗相加当成本次支出 |
| `report.rows` | 同题配对的结果。publicFalsePass 在汇总中表示公开通过但独立终评未通过 |
| `report.holdoutExample` | 6 题完整无调用错误时产生。按团队训练固定方案及条件选择器，整类留出信息抽取题比较 |

留组示例只用首稿公开检查的布尔值做路由。分组样本少于 3 个时使用训练集全局策略。按达标数择优，平局选调用少者。默认少于 10 道新题、出现回归、调用增加或没有改善都会记录相应信号。`autoDeploy` 恒为 false。示例忽略特征提取成本，无法代替阶段三的前瞻验证和阶段四的时间切分。

## 在线 DeepSeek 接口

这是独立的付费路径。仅在授权环境中给当前进程设置 `DEEPSEEK_API_KEY`，不要将密钥写进仓库。程序只向官方 Chat Completions 接口发送本包选定题面、候选和允许的提示。自定义任务也会被发送，先确认可以外发。不会执行模型生成的程序、访问用户项目或提交外部业务写入。

```sh
node cli.mjs live --model deepseek-flash --tasks 1 --teams A --max-calls 4 --out runs/ds-01
```

该例最多 4 个请求，每次输出上限 768 tokens。模型名以账户可用型号为准。适配器使用[结构化 JSON 输出](https://api-docs.deepseek.com/zh-cn/guides/json_mode/)和[关闭思考模式的 Chat 请求](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/)。无重试，HTTP 400、401、402、403、404、422、429 会中止后续派工。部分网络失败可能已经计费。没有费用上限或账单核验，调用次数限制不能等价换算成硬费用上限。

| 参数 | 约定 |
|---|---|
| `--teams A,P` | A 为单次解答。P 为两份无共享上下文的并行候选，再调用一次合并。单份可用时依预定顺序回退。P 与 Super Swarm 的 D、F 是不同实验条件 |
| `--tasks 1` 到 `6` | 取内置题库前 N 题，再按种子排序。默认种子 17 |
| `--timeout-ms 120000` | 首段加任一分支的请求与公开检查累计毫秒预算，包含合并。分支继承首段余量。排除检查点写盘、人工暂停、事后终评。同步检查函数需可信且短小，无法抢占其执行 |
| `--repairs 2` | V 最多追加的修订请求，可设 1 到 10。检查通过时不追加。同一失败成品再现则停。R 固定追加一次，无检查反馈。两者比较一整套做法，单独控制轮数可设 1 |
| `--max-calls 4` | 整批请求上限，启动前必须能覆盖最坏情况。每题 A 为 2 加修订上限，P 为 4 加修订上限。两组全跑 6 题、修订上限 2 时需要 60 |

分支出错会保留其上一次候选。报告对保留的候选独立评分。V 的 `deliver` 只说明通过当前公开检查。其它停止原因不构成验收证据。终评达标与发出提交许可分别记录。退出状态 0 表示程序正常，1 为启动或运行中断，2 表示批次完成但包含调用错误。任务本身答错会进入评分，不构成运行异常。

## 恢复与局限

```sh
node cli.mjs resume --out runs/demo
node cli.mjs resume --out runs/ds-01 --allow-live
```

在线恢复可能继续花费额度，必须显式提供 `--allow-live`。程序复用同一版本检查点。调用已经记录、回执不明时，保守标为 `interrupted_unknown` 并用尽该路径剩余时间，不重复外发。已收到的失败记录也不会自动补跑。并行请求共用一个步骤，写盘前崩溃可能同时失去两份回执。若异常退出留下 `.running`，核实文件中 PID 对应的进程已停止且目录无其它写入者，再移走这个锁文件。避免多个运行器共同写入。

本地校验和可发现意外改动。只恢复自己控制的目录，校验和无法证明文件来源。检查点含候选、题号和错误状态。不要公开原始运行目录。正式实验需要单独的盲评环境、受保护的题库、全队计量和权限隔离。当前运行器只针对 JSON 微任务，不能用作通用执行沙箱或无人值守后台服务。

## 在其他宿主复用

- **只用决策逻辑**　导入 `src/policy.mjs` 的 `decide` 和 `evidenceMatches`。传入宿主认定的目标、正整数版本、成品摘要及检查集版本。返回值由宿主落实。等待、停止、预算和授权归宿主管理。
- **更换模型**　参考 `adapters/deepseek.mjs`，实现异步 `ask({id,role,prompt,answers,issues}, signal)`。返回可序列化对象 `{answer,input,output,cached}` 或 `{error}`，并响应取消信号。以库方式调用 `newBatch(tasks,options)`、`execute(batch,tasks,ask,save)` 与 `report(batch,tasks)`。持久化回调 save 是同步调用。
- **增加任务**　按 `tasks/index.mjs` 提供 id、family、prompt、checkSetId、公开检查、终评。仅脚本演练需要 fixture。终评只能读取交付件。公开题库与模型输入隔离只发生在函数接口层，不能让能读文件的 Agent 访问评分目录。
- **接入 DSH**　参阅 [守卫示例和复现脚本](adapters/dsh/README.md)。运行器、DSH 守卫共享证据匹配函数，独立部署。守卫需要宿主提供当前版本和可信的验收结果。未集成完整 Web 界面。
- **准备真实研究**　`node plan.mjs` 仅输出另一个 8 题研究的排程，选择可选整数种子如 `node plan.mjs 42`。生成的是设计表，真实仓库、数据和 A、D、F 编排需接入相应宿主。勿把微任务样例结果当作预试成绩。

## 开源准备

项目采用临时名称 Agent Policy Lab，含 MIT 许可文本。包管理设置为 private，防止误发 npm。未发布到公共仓库。可先贡献宿主适配器、可独立复算的微任务、失败案例和跨宿主一致性测试。只共享已获授权、去标识化的最小测试数据，不提交密钥、原始对话或私有题库。
