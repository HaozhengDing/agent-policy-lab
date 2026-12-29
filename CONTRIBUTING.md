# Contributing

Small, reproducible examples of premature stopping or needless repairs are welcome. You can also contribute a host adapter, an independent checker, or a minimal regression test. English and Chinese are both welcome.

1. Give the starting candidate, public checks and expected decision. Use synthetic data.
2. Add a deterministic offline test. Keep provider calls opt-in and clearly marked as metered.
3. Run `node --test`. For benchmark changes, also run `python3 -B -X utf8 test/test_references.py` and `node pilot/verify.mjs`. See the [guide](docs/guide.en.md) before running stored model answers.
4. Describe any changes to the allowed tools, public feedback, budget, stopping rule or evaluation set. Test new policies on fresh tasks before claiming a performance improvement.

P02 records the exact implementation digests used in the pilot. For new research, keep the frozen version available for replay and add a separate version for incompatible changes. Avoid updating old scores in place. Record known limitations and later counterexamples alongside the original result.

Never commit provider keys, private questions, raw session logs, billing records or runtime directories. If a report includes user or third-party material, obtain permission and remove identifying details first. Review the staged diff before sharing it.

中文贡献者可以从[宿主接口](docs/host-interface.zh.md)、[复算说明](pilot/README.md)和[反例登记](docs/counterexample.zh.md)开始。优先提交可在本地复现的最小例子。
