# DeepSeek Harness 集成

## v0.2 独立会话

先看[真实试跑](../../docs/quickstart.zh.md)和[逐题报告](../../results/README.md)。[SDK 客户端](sdk.mjs)启动官方 DSH 的独立 sdk-minimal 进程，加载[配置补丁](pilot.patch.yml)和[本地插件](persistent.mjs)。每次请求用一个新会话。客户端核对模型、路由、可见答复摘要和用量。插件拒绝对模型开放工具，宿主在隔离环境运行程序检查。外层的[控制器](../../src/persistent.mjs)持有交付决定权。

这条路径不依赖已有的 Web 会话，也不接管用户的全局 /goal。下面的工具守卫是另一种供宿主集成的机制，未用于 P02 对照。

## 可选的完成请求守卫

这个插件检查经过 [DSH 工具守卫](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/core/tools/README.zh.md) 的 [`update_goal`](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/goal/tool-goal/README.zh.md) 完成请求。默认观察，显式启用 `enforce` 才拒绝缺证或版本不符的请求。暂停、阻塞、编辑和其它工具继续遵守 DSH 原有策略。

## 在受信任的宿主进程接入

下例假设在仓库根目录编写宿主入口，`ctx` 是已加载 `tools` 服务的 Cordis 上下文。先用 `await ctx.plugin(guard)` 单独观察，确认目标请求经过这个作用域。要改成强制检查，重新挂载时使用以下配置，避免同时挂两个实例。

```js
import * as guard from './adapters/dsh/index.mjs';

const snapshots = new WeakMap();
await ctx.plugin(guard, {
  mode: 'enforce',
  readSnapshot: agent => snapshots.get(agent),
  onDecision: event => console.log(event),
});
```

宿主必须另外实现可信验收。每当目标、成品、检查集或运行环境变化时，先清除对应 Agent 的旧记录。把当前成品固定为不可变快照，由独立检查器在该快照上运行。完成时先排除迟到的旧结果，随后原子更新同一 Agent 的记录。字段格式如下。

```js
// current 由宿主提取，evidence 由受信检查器返回，两者独立。
// 二者包含 goalId、正整数 revision、artifactId、checkSetId。
// evidence 另含布尔字段 passed，只有严格为 true 才能通过。
snapshots.set(agent, { current, evidence });
```

守卫同步读取快照，异步回调、读取错误、缺证、旧请求、版本不符都会在强制模式下拒绝。模型传入的证明字段不参与判定。仅宿主能写验收记录，保留测试、密钥和提交权限应在模型可写范围之外。宿主在发布或执行外部写入前仍需核对同一快照，避免检查后又被修改。

插件只记录事件类型、模式、状态、是否拒绝。观察事件表示请求到达守卫，无法证明 DSH 最终接受了完成请求。模型自然语言答复、直接调用目标服务、未挂载插件的作用域以及卸载后的调用均不受此守卫约束。宿主负责安装检查、资源上限、恢复、停止和真正的交付。

## 复现

从项目根目录运行 `node --test adapters/dsh/guard.test.mjs` 做无依赖单测。以下可选测试建议在独立副本运行。安装依赖需要访问 npm，测试本身离线执行。

```sh
npm install --prefix adapters/dsh --ignore-scripts --no-audit --no-fund --no-save --package-lock=false "@deepseek-ai/cordis@4.3.0" "@deepseek-ai/dsh-tools@0.4.0-rc.2"
node adapters/dsh/smoke.mjs
```

脚本使用真实 Cordis 和 DSH ToolsService，模拟提示词服务、工具注册根和 `update_goal` 的方法体，核对缺证、通过、成品变动、暂停、卸载五条路径。完整 Web 应用、真实目标会话和模型联调仍需单独测试。
