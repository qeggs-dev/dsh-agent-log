<!-- 20261212-003 -->

## approval-intercept 1.1.0：卡片先显示，通知只做伴随，第三按钮改为「在当前会话询问」

（用户 2026-12-12 要求「为已经显示审批卡片后才弹出 notice 卡片；使用默认卡片按钮改为将审批内容在当前会话中询问，即使运行中也会注入上下文」）。源目录 `dsh_plugins/approval-intercept`，独立 git 仓库，版本 1.1.0，提交 `a225434`；

`remove_bundle` → `install_bundle` 换模块代 + 刷新页面后生效。

### 架构变化

Host 不再注册 `approval/request` 监听、不再抢审批；官方答案链始终持有请求，官方卡先显示。

Client 半（`inject: ['sessions','uiSession']`）订阅 `ctx.uiSession.sessionStatus`，发现 `kind === 'approval'` 的 pending 卡且其 `sessionId` 不是 `retainedBy.mainView` 的会话时，等 900 ms（让卡先渲染）再 POST `/approval-intercept/notice`；

通知卡动作 allow/deny/ask。allow/deny 由 Client 调 `pending.answer('allowed-once' | 'rejected')` 回到同一张卡；

ask 由 Host 选**最近可见 presence 的主视图会话**（无则退回发起页面的 `currentSessionId`），用 `agent.steer()` 投递一条 `role:'user'`、`source.kind:'cordis-host-runner'` 的英文 `<approval_question>` 消息（空闲会话唤醒、运行中在下一个 step 边界进入上下文，正好符合「运行中也注入」）。

通知 120 秒超时、左划、卡片在别处被回答、切到该会话时撤下；通知不传 `sessionId`，按钮不会给待审批会话注入 `followup`。

### Host 路由

token（GET）、presence（POST）、notice（POST 创建 / GET `?id=` 读状态）、dismiss（POST）。全部先过 `connection.requestRejection`（本机裸请求 401/403，桌面页 200）；

没有 connection 服务时退回 Origin + 进程令牌。Origin 放行缺失/`null`/`dsh-app://app`/非 http(s) scheme，仅拒绝明确的外站 http(s)。

同一审批按 `sessionId + callId + toolName + reason` 去重（多窗口复用同一通知 id）。

### 验证

`scripts/host-harness.mjs` 56 项、`scripts/client-harness.mjs` 22 项全绿（node:vm 载入 client.js，脚本化 fetch + 手动定时器：延迟通知、payload、allow/deny 回写、ask/timeout 不回答、主视图不发、已结算不发、外部回答撤下、切换取消、销毁清定时器）。

### 实机

重启后裸 curl 四个路由 401；页面左上角先后为 `restart_dsh`、`approval-gateway-live`、`审批拦截 1.1.0 自检` 三张 pending 卡弹出新格式通知（标题 `审批请求：<工具>`、正文首行 `描述：`、三动作）；

点「允许一次」后自检会话 `outcome=approved`、通知清空。

**发现 / 坑**：同一个客户端的审批派发是**串行**的——一个未回答的 pending 会挡住后面的审批到达页面（表现：新会话的审批迟迟没有通知）。当时会话「新增 Session Utils 插件」有一个一小时前的 `restart_dsh` 审批挂着（重启其实已完成），它挡住后续；

用户授权后在通知卡上点「拒绝」解掉。**教训：批量替用户点通知前先确认这些 pending 不是别的会话正在等的工作**（本次一个 140 s 的批量拒绝循环被用户叫停；job 输出丢失，具体影响面未能逐个核对）。

### 未实机验证

ask 的实际注入（仅 harness 验证了目标选择/文本/`agent.steer` 调用；实机点 ask 会把消息注入当前会话）；多窗口下同一张卡的通知去重时机。

### 公开基线

README 只留入口，细节在 `docs/behavior.md` / `docs/boundaries.md` / `docs/verification.md`；

新增 MIT `LICENSE`（Copyright (c) 2026 Qeggs）、package.json `author/license/keywords`；

`dist/` 产出 `local-approval-intercept-1.1.0.tgz` 与 `approval-intercept-skill.zip`。
