# Agent Policy Lab · Persistent v0.2

[Project home](../README.md) · [Paired results](../results/pairs.csv) · [Full report in Chinese](../results/README.md) · [Contributing](../CONTRIBUTING.md)

The controller takes a candidate, checks it against a versioned goal, and requests a repair only when the checks fail. A revision must pass at least one additional check and preserve every previous pass. The host controls the budget and owns the final write. The first live adapter runs an isolated DeepSeek Harness SDK profile. No global DSH settings are changed.

## Start offline

Use Node.js 22 or later. Run these commands from the repository root. They require no npm dependencies or model access.

```sh
node examples/portable.mjs
node examples/portable.mjs --regress
node --test
```

The first example repairs a JSON invoice in two steps. In the second, fixing the amount also changes the currency. The controller rolls back and leaves the remaining failure visible. Both examples use a scripted worker.

Run `node pilot/viewer.mjs` to generate a self-contained Chinese report at `runs/persistent-v0.2.html`. Open it locally to inspect paired timings, fees, token counts and individual checks. The viewer does not execute candidate programs.

## Connect your own host

Import `pursue` from [src/persistent.mjs](../src/persistent.mjs). See the [invoice example](../examples/portable.mjs) for a complete integration.

| Input | Host contract |
|---|---|
| `initial` | Immutable candidate text. Serialize non-code objects to JSON |
| `getGoal()` | Read the trusted current goalId, positive integer revision and checkSetId synchronously |
| `verify(source)` | Return a nonempty ordered array of booleans in passed and permitted public diagnostics in failures |
| `attempt({source, failures, round})` | Return a complete replacement or null. Reserve resources and persist the intent before calling a provider |
| `budget()` | Supply remainingMs and remainingCalls. Optionally signal paused, cancelled or awaitingEvent |
| `record(event)` | Persist the decision and the artifact digest |
| `limit` | Maximum number of repairs, one by default |

Only a reason of `deliver` indicates that the current checks passed. Revalidate the goal and candidate before any external action. The host provides durable storage, permissions, cancellation, timeouts and wake-up. The controller does not run a background service.

## Replay the study

Use Python 3.9 or later with SQLite support. Windows defaults to the python command, Linux to python3. Set APL_PYTHON to override it. The first two commands below load the repository's reference implementations. The last command also executes the saved model candidates in isolated workers.

```sh
python3 -B -X utf8 test/test_references.py
node pilot/verify.mjs
npm run replay
```

Full replay requires Linux with /usr/bin/python3, sqlite3 bindings, Bubblewrap, prlimit and timeout, or Windows with WSL Ubuntu. Set APL_WSL to choose a different distribution. Run `python3 -B -X utf8 pilot/isolate.py` first to check the environment. The pilot used Python 3.14.4 inside WSL. Use a controlled test environment. This configuration is unsuitable for running arbitrary untrusted programs as a public service.

## Try a live repair

Install the pinned DSH version in a disposable project copy or set APL_DSH_BIN to the absolute path of its lib/bin.js. Supply DEEPSEEK_API_KEY in the process environment. The check command stays offline. The live and resume-live commands can incur charges. Only use data that can be sent to DeepSeek.

```sh
npm install --no-save --package-lock=false "@deepseek-ai/dsh@0.2.2-rc.1"
node persist.mjs check examples/goal.json
node persist.mjs live examples/goal.json runs/first
node persist.mjs status runs/first
```

The sample starts at 2/4 checks. The host uses deepseek-flash with high reasoning effort. The optional maxTokens field defaults to 6,144 and accepts up to 32,768 per request. Use decimal strings when exact precision matters. Live output directories may contain sensitive SDK records. Never publish them.

Create PAUSE or CANCEL in the run directory to stop at the next checkpoint. An active request can still incur charges. Remove PAUSE and run `node persist.mjs resume-live examples/goal.json runs/first` to reuse confirmed responses and the original deadline. Unconfirmed requests require manual reconciliation. Start a new run for a changed goal. The program writes the retained artifact to candidate.py.txt without overwriting the input.

## What happened on the eight tasks

The three paths shared their initial candidate. S kept it, R requested one independent review, and V checked it first and provided a counterexample only on failure. Each task had six public checks and sixteen held-out checks. All submissions were sealed before grading. Every candidate was graded twice, grouped by identical task and source within each batch.

| Condition | S perfect | R perfect | V perfect | R seconds | V seconds |
|---|---:|---:|---:|---:|---:|
| Original 6,144-token cap | 4/8 | 4/8 | 4/8 | 147.35 | 129.62 |
| Supplemental 32,768-token cap | 8/8 | 8/8 | 8/8 | 245.49 | 196.03 |
| Eight deliberately seeded defects | 0/8 | 8/8 | 8/8 | 108.56 | 67.85 |

Four original calls hit the token cap without a file. The second batch had no failing drafts, so V saved eight review calls and took 2.64 seconds longer than S. Both review strategies fixed every deliberate defect. The sample supports a latency saving on these tasks. It provides no evidence of a correctness advantage over review. Each condition ran once on the same eight tasks. Do not pool the batches.

A separate post-hoc audit found a SQLite integer overflow missed by every original check. Adding one example triggered one repair. Performance on five additional integer cases rose from 2/5 to 5/5, with the original 16/16 unchanged. The formatter oracle also missed two upper bounds. These findings are recorded separately in [the follow-up](../results/probe/report.json). The original scores remain frozen.
