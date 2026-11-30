<!-- 20261029-001 -->

## 插件「继续 / 默许」（〈项目目录〉/Deepseek_Harness_Wo…

**插件「继续 / 默许」**（`〈工作区〉/dsh-continue-task`，包 `@local/dsh-continue-task` v1.0.0，desktop profile bundle，行 id `continue-task` / entry `include:continue-task`，`application: applied`、无 warning）：`id:20261023-039` 那个已删除的 **dsh-continue-button** 的正确重做——当初靠 MutationObserver 改 composer 的 Send 按钮导致主线程死循环、界面冻结；

这次**完全不做 DOM 装饰**，改为在槽位 `conversation.input.left`（id `continue-task`、order 20，紧挨 session-bridge 的 `session-id-copy` order 10）注册**左右分体的一个控件**：左「继续」（接着做，正文明确写「**不回答**你问过的问题」）、右「默许」（接受上次提问/方案，只批准已提出过的东西，没有待决事项就必须一句话说明、不许硬造）。

### 为什么拆成两块

最初是单个按钮 + 一段「可能要继续、也可能默许了刚才的问题」的正文让模型自己判断，结果 Agent 最后一句只要是**建议而非提问**，随手一点就被读成「采纳了建议」——用户看到这个真实案例后决定拆开，把判断权交回用户。

### 配置

`continueMessage` / `approveMessage` 两个键（`message` 是前者的旧别名）；改 bundle 自带 patch 必须**重启**（bundle patch 不在 HMR 监听范围）。

### 投递

`ctx.agents.get(sessionId).followup({ id, role:'user', content:[{type:'text',text}], source:{kind:'cordis-host-runner'} })`，聊天里是折叠的插件触发行、不是用户气泡；

端点 `POST /continue-task/trigger` body `{sessionId, mode:'continue'|'approve'}` + 头 `x-dsh-continue-task: <token>`（令牌来自 `GET /continue-task/token`）。

**`followup` 的运行版语义（读 dsh-agent-loop 源码确认）**：它就是 `send(input,'next-turn',true)`，消息进 **next-turn** 队列而非 next-step，所以**生成中点不会打断当前回合**；

回合末尾 `if (!inbox.hasPending) return false` 会再开一轮，而每个回合只 `claim('next-turn',0,1)` **一条**，所以**连点 N 次 = 之后开 N 个回合**（不合并）；

`cancel()` 里有 `inbox.clear()`，排队期间按停止会把消息一起清掉；要「生成中插话、下一步生效」得用 `agent.steer()`（next-step）。

### 刻意不注册 Agent 工具

两半断言的都是用户意图，只有用户能声明。未加载会话返回 `{"ok":false,...}`、无令牌 403。

### 已验证

左/右两半各自端到端送达（用户实际点过并确认正常工作）、slot occupant active、自定义路由**不过 GUI 鉴权栅栏**所以 Origin + 令牌两道校验都留在插件里、`dsh-app://app` 也是合法 Origin。

### 未验证

按钮的视觉观感（无浏览器控制）。
