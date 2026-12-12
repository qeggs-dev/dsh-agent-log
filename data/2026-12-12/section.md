<!-- 20261212-002 -->

## DSH 审批卡的排版约定（2026-12-12 用户要求，dsh…

DSH 审批卡的排版约定（2026-12-12 用户要求，dsh-ssh 落地）：**标题/正文只放「做什么 + 为什么」**，不放完整原始内容（例如要执行的整条命令）；

原始内容交给卡片下方的副内容区——宿主审批面板 `ApprovalPanel` 会从配对的 tool call 参数里取 `args.command` 渲染成一条弱化的命令行，所以 ssh_shell / ssh_session(send) 的 `displayReason` 里不再拼 `→ <命令>`。

实现时把 `callId` 传给 `ctx.approval.request`（面板靠它配对工具调用才能显示命令行），`displayReason.{en,zh}` 只写目标、用途、后台/变量提示；审计用的 `reason` 字段也保持短句。

### 测试

live 用例断言审批请求里**不含**命令原文、但含 callId 与用途。提交 39f19c9（24 单测 + 45 实测全过）。
