# 把 Persistent 接到别的宿主

先运行 `node examples/portable.mjs`。这个[纯 Node 示例](../examples/portable.mjs)把发票汇总当成 JSON 文本，仅使用固定修订器。第一轮修正笔数，第二轮修正金额。加上 `--regress`，第二轮会同时改错币种，控制器回退到笔数正确的版本并返回 rollback。回退的候选依然有一项失败。这两条命令都不需要模型、DSH 或 Python。

## 最小接入

```js
import {pursue} from './src/persistent.mjs';

const result = await pursue({
  getGoal, initial, verify, attempt, budget, record, limit: 2
});
```

| 宿主提供 | 接口约定 |
|---|---|
| `getGoal()` | 同步返回当前目标的 goalId、正整数 revision、checkSetId。用版本标记检查顺序、实现、数据和依赖环境的变化。交付前再次核对 |
| `initial` | 一份非空的不可变文本快照。代码用 UTF-8 源码，结构化输出用 JSON 文本。没有首稿时返回 no-submission |
| `verify(source)` | 返回 `{ passed, failures }`。passed 是顺序固定、非空、逐项布尔的检查结果。failures 是允许对外发送的诊断，绝不含终评或敏感内容 |
| `attempt({source, failures, round})` | 返回一个完整的新文本快照或 null。只能修订，无权覆盖标准答案、签发交付或执行外部副作用。宿主应在发出请求前登记意图、扣减预算，再核对回执 |
| `budget()` | 同步返回 remainingMs、remainingCalls，可附加 paused、cancelled、awaitingEvent。用同一条截止时间覆盖整次运行，在外部调用中另实现超时和取消 |
| `record(event)` | 接收记录并妥善持久化。包含 goal、round、action、artifact 和 passed。回退时的 artifact 代表被拒绝的修订，最终保留件见返回值 |
| `limit` | 非负整数。最多允许多少次修订，默认 1。实际派工还会检查可用次数和时间 |

verify、attempt、record 可异步。必须信任验收器，禁止让候选程序与验收器共享任意写权限。若宿主用的是文件树，可用指向只读快照的不可变清单作为 source，校验前和真正写出前都核实被引用内容。

## 何时交付

返回结构为 `{source, round, reason, passed}`。只有 reason 等于 deliver 才表示通过当前检查。先重新核对目标版本、成品和检查集，再由宿主决定是否执行对外提交。外部写入需单独授权、去重与确认。

| 结果 | 含义 |
|---|---|
| deliver | 当前目标的全部公开检查通过 |
| rollback / unchanged | 修订引入回归、没有严格增益或没有新版本，保留上次快照 |
| limit / deadline | 次数或时间用完，未获得完整验收 |
| superseded / cancel | 目标已变或收到取消。禁止发布旧结果 |
| pause / wait | 交还控制权，由宿主保存状态、接收事件并恢复 |
| no-submission | 无法修订空首稿。可单独设计续写或重新生成策略 |

控制器不主动唤醒进程，无法中断已经在执行的同步函数。宿主负责进程锁、持久化、计量、限流、取消、工具权限和崩溃恢复。实际接入见 [文件宿主](../src/goal-file.mjs) 和 [DSH SDK 客户端](../adapters/dsh/sdk.mjs)。实验只允许每支一次修订，示例宿主支持受限多轮。
