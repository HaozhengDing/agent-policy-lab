# 复算 P02

本目录包含 8 份 Python 起始文件与题面、公开验收、独立终评、参考实现、单人 DSH 调度与复算程序。题包在三组交付全部锁定后公开。新模型可以拿它做回归测试。需要盲测时请另外命题。

## 先核对已发布的结果

在仓库根目录执行。使用 Node.js 22 以上和 Python 3.9 以上。Windows 默认调用 `python`，Linux 默认调用 `python3`，可用环境变量 `APL_PYTHON` 指定解释器。标准库即可。两种检查都不连接 DeepSeek。

```sh
node pilot/verify.mjs
node pilot/verify.mjs --replay
```

第一条从参考程序、题包、公开回执和匿名评分重建统计量，校验文件摘要、票号、分支来源、用量、分数、策略成本与批次顺序。它会加载仓库的参考实现，不执行候选。第二条还会逐份运行候选并重建验收诊断，核对真实修订提示的摘要，依赖 [Linux 或 WSL 的隔离环境](../docs/quickstart.zh.md)。复算刻意失败就应当排查，勿以重新生成汇总代替核对。

- `results/<批次>/freeze.json` 固定模型、输出上限、顺序、实现、公开与留出检查的摘要，并记录校准结果。源码统一 LF 计算摘要。
- `sealed.json` 记录封存时间、请求数和提交清单摘要。`state.json` 是与摘要匹配的实验账本，只含可见答复、匿名票号、请求摘要、计量、时间和决策记录。
- `blind.json` 按匿名票号存储终评向量及重复执行的票数。`summary.json` 汇总每种部署路径及每题表现。共享的首稿在部署比较中各算一次，在 `actual` 中只算一次。
- `cases.py`、`data_cases.py` 给出检查实例，`references/` 是受信任的标准答案，`specs.py` 是起始稿和约定。答题会话不能浏览这些文件。`worker.py` 只接收候选代码和本次检查的输入，预期输出留在外面。
- 每题 6 项公开检查中有两项展示在题目中，另四项在失败时可进入诊断。16 项独立终评不出现在任何求解请求中。达标要求至少 13/16 且前两项全对。P02C 主要看 16/16。

## 另起一批真实请求

使用已授权且匹配的 DSH 和隔离环境，按[快速开始](../docs/quickstart.zh.md)安装。先另建私有目录，避免让 DSH 日志进入版本库。下例的 `run --live` 会产生费用，`prepare`、`check`、`score` 不调用模型。

```sh
node pilot/run.mjs prepare runs/replication
node pilot/run.mjs check runs/replication
node pilot/run.mjs run runs/replication --live
node pilot/score.mjs runs/replication
```

P02B 用 `node pilot/extended.mjs prepare DIR`、`check DIR`、`run DIR --live`、`score DIR`。P02C 给其中每一步加 `--faults`。三者分别使用全新目录。扩展批次从原始代码生成逐文件校验的临时副本，`APL_WORK` 可指定临时文件的父目录。若联合研究多个批次，应先锁定全部候选，再运行任一 `score`。三组的估算限制分属各自的命令，复现实验者需自行检查合计及最新费率。

有正常回执的已完成步骤可从原目录继续执行同一 `run`。存在未确认请求时程序停止。先人工核对，不要清空账本重复付费。原始目录可能包含高度敏感的 DSH 本地记录。

### 在私有目录内生成本次报告

新建空目录 `runs/report`，只把此次复现生成的 `freeze.json` 和 `sealed.json` 复制到该目录，随后运行以下命令。此步骤不会上传文件。

```sh
node pilot/publish.mjs runs/replication runs/report
node pilot/analyze.mjs runs/report --build --replay
```

扩展批次用 `node pilot/extended.mjs analyze runs/report --build --replay`，P02C 另加 `--faults`。导出器核对字段及若干敏感模式。它无法替代逐项人工审查，不要分享外部项目代码、客户数据、凭据、原始会话或未获授权的模型答复。

## 如何读复算结果

摘要可以证明公布的文件彼此匹配，不证明第三方曾在某时收到请求。模型采样、推理耗时、缓存及服务版本会变化，重新调用无法保证得到同样文本。按已发布的候选重算分数和统计量是可重复的部分。若要改变判题规则或修订策略，请另存为新试验，保留原版供复算。
