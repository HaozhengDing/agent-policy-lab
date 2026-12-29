# 在 DeepSeek Harness 上验证一份 Python 候选

这个小型宿主把 DSH 的推理、程序化验收和停止决策分开。它面向有明确输入和预期输出的单文件任务。每轮只把任务要求、上次保留的代码和失败的公开用例交给模型。保存上次通过的检查，若修订丢失任何一项或没有净增加，则保留旧版。适合试用，不是权限隔离产品。

## 环境

- Node.js 22 以上。DSH 插件专门按 @deepseek-ai/dsh 0.2.2-rc.1 的 SDK 事件与工具清单校验。建议使用独立副本。安装 DSH 需要联网。已有匹配版本时可以把 APL_DSH_BIN 指向该包 lib/bin.js 的绝对路径，Windows 还会查找当前 npm 全局安装。
- 宿主 Python 3.9 以上，Linux 或 Windows 加 WSL Ubuntu。Linux 环境需要 /usr/bin/python3、sqlite3 的 Python 绑定、bubblewrap、prlimit 和 timeout。可用 APL_PYTHON 选择宿主解释器，APL_WSL 指定 WSL 发行版。试验使用 Ubuntu 的 Python 3.14。
- 默认不把当前用户的 DSH 扩展、全局 Skills 或现有会话带入试验。启动专用 sdk-minimal profile，移除终端、文件读取、MCP 与重试，并通过插件拒绝模型工具请求。外部检查器在隔离的 Linux 进程运行，候选不能直接触及 API 凭据和工作区。
- 不执行来源不明的项目。Bubblewrap 的实验配置适用于这组受控小任务。无法提供跨主机的强隔离保证。不要在含敏感数据的生产机上作为任意代码执行服务使用。

## 第一步　离线检查

在仓库根目录运行，先检查沙箱是否正常，再看示例首稿哪几项失败。下面的检查不用模型。

```sh
node --test
python -B -X utf8 test/test_references.py
python -B -X utf8 pilot/isolate.py
node persist.mjs check examples/goal.json
```

在只安装 python3 命令的系统上，用 python3 代替上面的 python。示例按订单版本汇总，但故意漏掉去重和撤销。初始检查向量为 [true, true, false, false]。

## 第二步　可选的真实修订

若没有匹配的 DSH，可在项目副本中运行以下安装命令。

```sh
npm install --no-save --package-lock=false "@deepseek-ai/dsh@0.2.2-rc.1"
```

在环境中配置 DEEPSEEK_API_KEY。不要把真实值写进示例、命令行参数、Git 或日志。下列命令会发出收费请求。仅使用可向模型服务发送的内容。若初次检查已经全部通过就不会请求模型。

```sh
node persist.mjs live examples/goal.json runs/example-01
node persist.mjs status runs/example-01
```

自定义 JSON 需要 goalId、正整数 revision、objective、initial 源码、checks 数组（每项有 input 和 expected）、maxRepairs（1 到 5）及 seconds（1 到 3600）。模型使用 deepseek-flash、high。每次输出上限默认 6,144 tokens，字段 `maxTokens` 可设为 1 至 32,768 的整数。该上限包括思考，较难任务可能在代码交付前用尽。提高上限会提高潜在费用，程序不会自动提额或重试。实际费用由提供方决定。

此示例宿主按 JavaScript 的 JSON 数值语义比较结果。需要精确比较大整数或高精度小数时，请将它们编码为十进制字符串，并在任务中约定输出格式。超过安全范围的 JSON 整数会中止运行。每次发给模型的目标、程序和诊断合计最多 32,000 个 UTF-8 字节。

输出目录包含 progress.json、执行回执与本地 DSH 会话。结束时可用的候选写入 candidate.py.txt，**只在 reason 为 deliver 时表示已通过指定检查**。这不代表不存在未覆盖的错误。不会直接覆盖源文件。请保留敏感运行目录在本机，切勿发布 SDK 原始日志。

`status` 无需密钥，只读本地状态。运行中可以看调用数、是否正等回执以及最后的决策。若出现意外退出，.running 可能是上次残留的锁，需要核实进程。状态摘要及保存的候选文件有完整性校验，可识别意外修改。它无法证明文件来源，只恢复自己控制的目录。

## 第三步　暂停、恢复和版本变化

在运行目录创建文件 PAUSE 或 CANCEL，会在下一个检查点暂停或取消，已经发出的请求可能继续消耗费用。解除暂停后，用同一份未修改的目标文件显式恢复。

```sh
node persist.mjs resume-live examples/goal.json runs/example-01
```

恢复时复验首稿并重放已确认的答复，使用原有截止时刻和修订次数。已经终止的任务只返回保存的结果。检测到目标版本改变或调用意图没有回执时，停止自动派工。对不明状态先核对外部用量和日志，不能盲目重复。异常退出若留下 .running，确认其中的进程已经结束并且无别的写入者，再移开这个锁文件。改目标后请更新 revision 并创建新运行目录。

## 接入自己的 Harness

`src/persistent.mjs` 导出的 `pursue` 接收六种宿主能力，分别读取当前目标、验证候选、发起修订、读取剩余资源、记录决策、提供首稿。它不绑定 DSH。适配时把程序判题器换成你的业务验收器，保持验收用例顺序和含义固定，变更时提高目标版本并更新 checkSetId。跨进程的资源、授权、状态锁与真正发布由宿主负责。

`adapters/dsh/persistent.mjs` 提供本次实际加载的 SDK 会话插件。`adapters/dsh/index.mjs` 是另一种可选的 update_goal 守卫。受控试验通过 SDK 和外部决策器执行，没有改装你日常使用的 DSH Web 页面。
