<!-- 20261129-003 -->

## @local/dsh-tool-sleep 定位从「仅调试」改为通用等待工具…

**`@local/dsh-tool-sleep` 定位从「仅调试」改为通用等待工具，并按 R-006 把面向模型的文本统一成英文**（2026-11-29；用户先说「不再仅限于调试，而是当 Agent 希望能够等待一段时间的时候就能使用」，随后对「要不要统一成英文」答「按规则来吧」）。

线上工具描述开头为 `Waits for the requested duration, then returns. Use it whenever the agent needs time to pass: …`，`ms` 说明为 `Wait duration in milliseconds, non-negative. 0 returns immediately.`，render 为 `Waited 133 ms (requested 120 ms, offset +13 ms).`（截断时加 `, clamped to the N ms cap`，被取消时加 `; cancelled by another plugin (<reason>)`），错误信息 `Error: invalid \`ms\`: expected a non-negative finite number of milliseconds` 也为英文。

同步改掉 index.js 模块头注释的 debug-only、README 的 debug-only 与示例文案、locale/zh.json 标题→「等待工具（sleep）」、locale/en.json 标题→「Sleep」、package.json description；

行为与 sleepControl 接口（active/cancel/cancelAll/on/off 及 waitControl 桥）未改。tests/hooks.test.mjs 新增测试：描述/参数说明/三种 render 输出都不含 CJK、不得出现 debug-only；

`node --test --test-isolation=none` **13/13 全绿**。重启后子代理复述描述与三次实调确认线上即新文案（R-059）。仓库 dsh_plugins/dsh-tool-sleep 自 2026-11-15 起的改动仍未提交（含本次），未代用户提交。

<!-- 20261129-009 -->

## sleep 工具按 R-005 补上审计必填 description（2026-…

**`sleep` 工具按 R-005 补上审计必填 `description`**（2026-11-29，另一会话发起审计修复请求）：参数 `description`（string）设为必填，进 `required: ['ms','description']`；

执行前校验——非字符串 / 空白 / 含控制字符（含换行、制表）/ 超 500 字符一律抛错（错误信息英文，R-006），且**先校验再起定时器**，被拒的调用不会留下等待；

结果新增 `purpose`（校验后的 trim 值）并进 output schema required，render 改为两行：`Purpose: <purpose>` 加 `Waited …`。`ms` 非数字 / 负数仍单独拒绝。

测试 **16/16**（`node --test --test-isolation=none`）：新增缺失 / 空白 / 换行 / 制表 / 超长拒绝、500 字符边界、purpose 回显、Purpose 行、非数字 ms。

改完 `remove_bundle` → `install_bundle` 重装，**实测无需重启即生效**（新 schema 与 Purpose 行立刻可见，换行值被拒）——该观察已就地补进 R-059 的修正说明。提交 `0d373ff`（3 files changed, +163/−29）。
