<!-- 20261206-002 -->

## 可读预设 1.3.0：加载是运行时覆盖层，且覆盖层跨重启存活

（`dsh_plugins/dsh-readable-preset`，commit `961db15`）。

中间版本 1.2.0 的「写 `agent-preset/selected`」方案被用户当场否决（原话「这个修改怎么会导致主模式也改了」）并已回退——写那个事件等于把加载变成换主模式：标题栏标签、`session_info.agentPreset`、宿主恢复路径全认新值。

### 最终设计

①**会话日志不动**：load/unload 只 `recompose`，不写任何事件，`session_info.agentPreset` 与标题栏标签保持会话原有预设。

②**覆盖层记在插件侧**：`$DSH_HOME/plugin-data/dsh-readable-preset.json`，结构 `{version:1, sessions:{sessionId: presetId}}`，临时文件+rename 原子写；写失败不影响本次切换，只在工具结果里注明。

③**重启恢复靠 `agent/created`**：该事件是 serial 且被宿主 await（文档原话「listeners run in order and are awaited before creation resolves. AgentLoop holds queued input until all listeners finish」），监听器里 `recompose(agent.ctx, overlay)`，所以在第一步之前覆盖层已就位；

顺序是工厂 setup（挂载会话自己的预设）→ enter → announce(`agent/created`)，因此在 announce 里重绑不会被 setup 覆盖；recompose 失败（预设已删）就丢掉记录并 warning。

④卸载 = recompose 回 `recordedPreset`（`agentPreset` 投影）+ 删记录。验证（本会话实测）：load minimal 后 `session_info.agentPreset` 仍是 cordis、`agent-preset/selected` 仍是 3 条（历史遗留）；

重启后 `list_agent_presets` 报 “started as cordis, currently runs minimal”，`session_info.agentPreset` 仍是 cordis；

unload 后记录删除（store 里只剩别的会话一条）、`/state` 回 `baseline:cordis current:cordis loaded:false`。

⑤**已知副作用**：minimal 预设下的 `pwsh` 在本机起不来（`PTY shell exited during startup`）——minimal 只装 `persistent-pwsh`（PTY 持久 shell + `isolate: terminals`），与覆盖层无关，切回 cordis 立即恢复；

换模式后第一次 shell 调用也可能因旧 PTY 被销毁而失败。⑥覆盖层按 session id 记忆：fork 不继承；已删会话会留一行，预设不可用时自动丢弃。

<!-- 20261206-005 -->

## 可读预设 1.3.1：模式浮层「点开就消失」已修

（`dsh_plugins/dsh-readable-preset/client.js`，commit `ea28dac`）。症状（用户原话）：「点击加号后，悬浮框消失而已」「直到我再次点击它之前，不会自己回来」「会话调用新工具时会消失」。

### 根因

面板打开时挂了 `window.addEventListener('scroll', onScroll, true)`，任何面板外的滚动都 `setOpen(false)`；而聊天区在 agent 每次工具调用 / 流式输出时自动滚到底 → 一调用工具菜单就自关。

### 修法

滚动不再关闭，改为按 `+` 按钮的 `getBoundingClientRect()` 重新 `place()` 定位；只有按钮 `rect.bottom < 0 || rect.top > window.innerHeight`（滚出视口）、外部 `mousedown`、Escape、切换成功才关。

另加模块级 `openSession`：`useState(() => openSession === sessionId)`，组件被槽位重挂时恢复展开态（重挂会清空 React state，否则面板直接被吞）。

### 验证

重启后在本会话用 developer_console 打开菜单（rect 597,82）并真实滚动会话容器 5464→5224，面板仍存在、位置不变、4 项齐全（旧版会立刻关闭）。

### 另记一条工具事实

`access_run` 在本 PTC 组装里**无法派发只经 `run_code` 暴露的工具**（如 `developer_console`），会返回 `unknown tool "developer_console": only run_code is callable directly`——批次审批只能包「直接可调用」的工具；

用户 2026-12-06 建议「用 access_run 组合审批」本身可行，但在这类工具上要退回 run_code 单独调用。

<!-- 20261206-007 -->

## 可读预设 1.3.2：快速连点模式「只保留最后一次」

（`dsh_plugins/dsh-readable-preset`，commit `cdc3b6a`）。用户 2026-12-06 澄清：要的是「希望只有最后一次修改生效，前面的修改会被覆盖」，不是排队全部执行（我 1.3.1 一度反着改成 FIFO 全部排队，已回退）。

### 改法

①客户端 `run()` 只把最新一次写进 `pendingRef`，并加 `CLICK_COALESCE_MS = 120` 防抖——连点合并成一次 `/apply`；

`drain()` 用 `while (pendingRef.current !== null) { const next = pendingRef.current; pendingRef.current = null; await applyOne(next) }`，请求在飞时来的点击替换待发送的那一条而不是排队；

`drain` 结束后 `hide()` 关菜单。

②Host 加 `serializeApply(sessionId, task)`：同会话 load/unload 用 promise 链串行（`applyChains` Map + `previous.then(()=>undefined,()=>undefined).then(task)`，尾部清理），避免两个并发 `recompose` 在 registry 的异步 rebind 里交错并覆盖写 `$DSH_HOME/plugin-data/dsh-readable-preset.json`。

③所有入口（load/unload 工具、HTTP `/apply`）都走 `serializeApply`。

### 注意

客户端改动刷新页面即生效；Host 串行化要重启进程才生效。

### 验证

`node --check` 两侧通过；页面实测没做（`ui_restart` 审批两次 15s 超时，用户当时不在），刷新后可直接连点几个模式确认最终停在最后一个。

<!-- 20261206-015 -->

## 可读预设 1.3.3：标题栏「+ 与模式胶囊有时整个消失」= React 钩子顺序错误

（`dsh_plugins/dsh-readable-preset/client.js`，commit `fe12fc5`）。症状（用户 2026-12-06 下午）：「有的时候整个 UI 都消失了」，进一步澄清是**功能还在，但 + 与胶囊没了**；截图为证（标题栏只剩「创造模式」标签与子智能体）。

### 根因

1.3.2 加连点合并时把 `useRef`/`useEffect` 写在了组件两个 `return null`（`sessionId` 为空 / `live.status === 'unavailable'`）**之后**；

只要 `/state` 有一次失败把状态翻成 unavailable，下一次渲染的钩子数就与上次不同 → React 抛 “Rendered more hooks than during the previous render” → **整个 slot entry 被清空**，表现就是控件消失且不会自己回来。

### 修法

把 `pendingRef`/`drainingRef`/`timerRef` 与清理 `useEffect` 全部移到早退之前；另给 `glyphOf(name)` 与 `row.description` 加类型兜底，避免脏数据在 render 里抛错。

### 可复用教训

客户端 slot 组件里任何 hook 都必须在早退/条件渲染之前；slot entry 抛一次错就整块消失，且控制台只有 “slot entry crashed”，页面上很难联想到插件。

### 验证

`node --check` 通过；用户 2026-12-06 刷新页面后确认「正常了」，+ 与胶囊恢复显示。

<!-- 20261206-017 -->

## 可读预设 1.3.3→1.4.0：卸载时也注入上下文

（`dsh_plugins/dsh-readable-preset/index.js`，commit `004de64`）。用户要求「取消时加一个上下文注入」。

### 实现

`unloadPreset` 在 `recompose(agent.ctx, baseline)` 与 `forgetOverlay` 之后调用新的 `deliverUnloadNotice(ctx, agent, loaded, baseline)`——先 `presetDeclaresPersona(ctx, baseline)` 判断恢复的预设是否自带 persona 行；

有则用 `readPresetPrompt`（走 `systemPrompt.assemble`，读到的是恢复后的真实系统提示词）并截断到 `MAX_PROMPT_CHARS`，拼进 `renderUnloadNotice` 的 `<persona-prompt>` 块；没有则只发一句「该预设不声明 persona」。

notice 走 `agent.inject(createUserMessage({ source: { kind: NOTICE_KIND, form: 'notice', summary } }))`，与加载时同一 kind。工具结果里会写注入是否成功（成功且带 prompt 时给字符数）。

旧的「卸载不碰提示词」的设计被这条覆盖：**被卸载模式的提示词不删不改，只是恢复的预设重新领衔**。版本 1.4.0；`node --check` 通过；Host 改动需重启 DSH 生效（未重启验证）。
