<!-- 20261206-003 -->

## dsh-quick-restart 1.4.1（commit 9…

dsh-quick-restart 1.4.1（commit 9d56814，2026-12-06）修复 PTC / Code Mode 下重启不续跑：旧续跑状态位只扫顶层 tool/call，而 PTC 的 restart_dsh / acknowledge_restart 是 run_code 子调用，记成 tool/ptc-dispatch（旧版 tool/code-dispatch），且 arguments 是对象而非 JSON 字符串。

新模块 src/resume-bit.js 统一识别顶层与子调用；要求最新、成功、未 opt-out；未落定的 start、错误结果、续跑消息都不触发。新增 8 个单测，全量 52/52 通过。

2026-12-06 02:35 的协调重启里本会话在 PTC 中用 run_code 调 acknowledge_restart，重启后已自动续跑，实测生效。
