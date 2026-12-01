<!-- 20261201-001 -->

## Session Utils 设置页新增「常规」标签（2026-1…

Session Utils 设置页新增「常规」标签（2026-12-01，提交 b5cb269）：把原来只读插件 config 的六个常量做成可运行时修改的设置：allowCrossWorkspace（布尔）、markSender（布尔）、waitTimeoutMs（1s–600s）、wakeGraceMs（0–30s）、maxListedSessions（1–100）、maxChars（≥1）。

### 实现

host 里用可变的 `general` 对象 + `applyGeneralSettings(patch)` 钳制，替换了原来 28 处常量引用；GET `/session-utils/api/state` 返回 general；

POST `/session-utils/api/general` 应用并写入 profile 的 `session-utils.json` 的 `general` 字段（启动时异步加载覆盖 config 默认）；

客户端 SettingsPage 增加「常规」tab（4 个 tab：常规/权限/提供方/关于），表单含两个布尔 + 四个数字字段，保存后立即生效。config 仍是未保存文件时的默认值。

### 验证

接口 GET/POST 正常（maxChars 9000→12000 回滚）、文件写入、tab 与 6 个字段渲染、单测 93 项全过。用户可以使用子代理，但本次由主会话直接完成。

<!-- 20261201-007 -->

## Session Utils 新增 session_export…

Session Utils 新增 session_export / session_import（2026-12-01，提交 df544a3）：导出把一个会话（header + 全部事件 + title）写成 zip，zip 内单个 `session.json`（format `dsh-session-utils/session-export`、version 1、exportedAt、header、title、events）；

导入读 zip → sessionController.create 新建会话 → 用 live.append(type,data,opts) 逐事件回放（带 surfaceOp/sourceEventSeqs），失败则归档半成品。

两工具都属于写工具（默认审批），参数：export 有 session_id/path/overwrite/workspace_id，import 有 path/workspace_id。zip 读写自带在 `archive.js`（STORE 写、STORE/DEFLATE 读、CRC32），无第三方依赖；

package files/exports 加 archive.js。

### 实测

导出子代理会话 60aa5fcd 得到 23 事件的 234070 字节 zip；导入得到 session-672a226c（回放 23 事件，标题保留，session_info 显示 29 事件因创建时自动追加），随后归档测试会话。

### 测试

archive 3 + host 94 全过，版本升 0.4.0，徽章 tools-18。

<!-- 20261201-008 -->

## Session Utils

`session_title` → `session_set_info`（2026-12-01，提交 bd62288 + bcbf6c0）：与 session_info 相对，一次可设置 title / model / reasoning_effort / agent_preset（至少一个）。

### 实现

title 走 sessionController.rename；model 走 resolveModelChoice + sessionController.selectModel；preset 走 ctx.get('agentPresets').select(agent, preset)。

应用顺序 model → agent_preset → title（避免模型不可用时标题已改的半成品；实测 deepseek-pro 在此部署不可用，失败后标题未被改）。

输出 `{ ok, sessionId, applied: [...], title?, previousTitle?, model?, reasoningEffort?, agentPreset? }`。

provider 操作 `rename` → `setInfo`，WRITE_TOOLS/settings/测试/文档同步；本地 provider 映射 runLocalTool('session_set_info')。

### 注意

session_info 的 agentPreset 来自 header（初始 preset），preset 切换是运行时的 agent-preset/selected 事件，所以两者可能不同。

### 测试

host 96 + archive 3 全过；版本 0.4.1。

### 实测

创建临时会话后 set_info(title+model) 首轮因 deepseek-pro 不可用报错（当时顺序 title 先应用）；换 deepseek-flash 成功；单独 title、preset 均成功；修正顺序后复测失败调用不再改标题；临时会话已归档。

<!-- 20261201-009 -->

## Session Utils

去掉轮询等待（2026-12-01，提交 a0dd307）。

原来 waitUntilIdle/waitUntilRunning 用 setInterval 每 400ms 轮询 ctx.agents.get(id).status（POLL_MS=400），用于 session_wait 和写工具前面的 settleBeforeWrite。

DSH 其实有事件 `api-session/status'(sessionId, running)`（以及 `agent/status`），于是改成 `waitForStatus`：先查当前 status 覆盖竞态，再 ctx.on('api-session/status') 订阅，超时 setTimeout 返回 {matched:false, waitedMs}，abort 走 reject；

去掉 pollUntil 与 POLL_MS。测试 harness 增加 setAgentStatus 辅助（更新 state.agents 并触发 state.listeners.get('api-session/status')），session_wait 的 50ms 翻转测试改用它。

剩余 setTimeout 都是超时/UI 计时（callback 超时、复制按钮 1.6s），不是轮询。

### 实测

临时会话 create(text)+session_wait 返回 produced，waitedMs=2050（turn 结束时立即返回），随后归档。测试 host 96 + archive 3 全过。

<!-- 20261201-010 -->

## Session Utils 新增 session_active…

Session Utils 新增 session_active / session_sort，并给 session_list 加 offset（2026-12-01，提交 e6a6276，版本 0.5.0，工具 20 个）。

session_active（只读）：用 ctx.agents.get(id)?.status==='running' 找运行会话，沿 summary.parentSessionId 上溯到根，运行中的子代理归到根会话；返回 via（running 后代 id）与 runningSessions；

默认跨工作区，workspace_id 可筛选。session_sort（写，审批）：把目标移到 index（0 起）或 top/bottom；

DSH 自身按 updatedAt 排序、无手动顺序 API，所以顺序存在 profile `session-utils.json` 的 `order` 数组，session_list 优先按它排、未列入的按 updatedAt；注意 GUI 侧栏不受影响；

total/previousIndex 基于 controller.list() 全量（含归档/子代理），与 session_list 的 total 可能不同。session_list 新增 offset：排序后 slice(offset, offset+limit)，total 不变。

provider ops 增加 active/sort；文档/README/徽章 tools-20/settings 同步。

### 测试

host 100 + archive 3 全过。

### 实测

session_active 正确把运行子代理 2bb5a803 归到父会话 51c50d4a；session_list offset=1 limit=1 返回第二行；sort top 后目标变第一，恢复 index 7 后回到原顺序。

<!-- 20261201-011 -->

## Session Utils 移除 session_sort，新增…

Session Utils 移除 session_sort，新增 session_stop / session_cancel（2026-12-01，提交 aefe9d6，版本 0.6.0，工具 21 个）。

### 原因

DSH 按 updatedAt 排序、没有手动顺序 API，插件级 `order` 只影响自己的 session_list，用户决定去掉。session_cancel（写，审批）等价用户停止按钮：`ctx.sessionController.cancel({ sessionId })`，保留 inbox；

返回 {cancelled, accepted, running}；未运行则返回 cancelled:false 不弹审批。

session_stop（写，审批）像 agent_stop：`ctx.agents.get(id).cancel({ kind: 'user' })`（不带 keepInbox，丢弃排队/steering），随后 waitUntilIdle 最多 30s；未运行返回 stopped:false 不审批；

返回 {stopped, running, cancelled?, waitedMs?}。provider ops：sort → stop/cancel；WRITE_TOOLS/settings/文档/locale 同步；version 0.6.0，徽章 tools-21。

### 测试

harness agentFor 增加 cancel（记录 cause/options 并置 idle+发 api-session/status），sessionController 增加 cancel fake；host 102 + archive 3 全过。

### 实测

两个临时会话各 sleep 30s，cancel A 返回 accepted:true 并随后 idle，stop B 返回 stopped:true/waitedMs:4；两者已归档。
