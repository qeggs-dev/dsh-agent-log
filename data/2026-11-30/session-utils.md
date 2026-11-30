<!-- 20261130-001 -->

## Session Utils 子代理支持（2026-11-30）…

Session Utils 子代理支持（2026-11-30）：① 所有接受 `session_id` 的工具现在都支持 `<父会话 id>/<子代理 id>` 寻址——`splitSessionRef` 拆分后由 `resolveSessionRef` 校验子会话的 `parentSession` 必须等于父 id（不匹配报 `is not a subagent of … (its parent is …)`）；

显式寻址时跳过原有的 `assertNotSubagent` 拒绝。

覆盖 session_exists / session_send / session_wait / session_title / session_cancel_sleep / session_cancel_wait / session_archive / session_fork / session_move / 新工具。

② `session_send` 对子代理改走 `ctx.get('subagents').sendMessage(exec.agent, targetId, content, {signal})`（DSH 普通 controller 会以 `owned by subagent routing` 拒绝；

subagent 投递固定 steer），返回的 messageId 用于 callback。

③ 新工具 `session_subagent_list`（只读）：列出 `sessionController.list()` 中 `parentSessionId === 目标` 的子会话，按活跃排序，带 title/running/live/blank/archived/updatedAt；

接受 `parent/child` 形式列孙代理，`include_archived` 可选。实测：父会话列出子代理 d24e223f；`session-51c50d4a…/d24e223f…` 的 exists 命中、错父被拒；

通过该形式 send 返回 messageId 并让子代理回复 SUBAGENT-OK，session_wait 也接受该形式。单测 73 项全过。已知边界：rename/fork/move 对子代理仍受 DSH 路由限制（rename 需要 resolveAgent，会拒绝子代理）。

<!-- 20261130-002 -->

## Session Utils 新增工具 session_self_id（2026-11-30…

Session Utils 新增工具 `session_self_id`（2026-11-30）：无业务参数（只需审计 `description`），返回 `{ ok, sessionId, title? }`——`sessionId` 是调用方自己的会话 id，`title` 取自该会话内存快照里最新的 `session/title`（没有就省略）。

只读、无需授权、15s 超时。用途：把 id 喂给 `session_send` / `session_wait` / `session_fork`，或让别的会话能定位自己。实测返回 `session-51c50d4a-…` + 标题「新增 Session Utils 插件」。单测 74 项全过。

<!-- 20261130-003 -->

## session_subagent_list 补上可读身份（2026-11-30…

`session_subagent_list` 补上可读身份（2026-11-30，承 20261130-001）：原来只给 sessionId/title/running/live/blank/updatedAt，现在每行还带 `ref`（`<父 id>/<子 id>`，可直接喂给其它工具）、`path`（DSH 名称路径）、`name`（预留名，如 agent-1）、`label`（派生标签，如 bus check）、`mode`（continuable / one-shot / external）、`activity`（running / inactive）、`depth`。

数据来自 `ctx.get('subagents').listDescendants(targetId)`，只取 `kind === 'child' && parentId === targetId` 的行；取不到时省略这些字段只回落 summary。

实测本会话子代理返回：ref=`session-51c50d4a…/d24e223f…`、path=agent-1、name=agent-1、label=bus check、mode=continuable、activity=inactive、depth=1。单测 74 项全过。

<!-- 20261130-004 -->

## session_subagent_list 再补两块（2026-11-30…

`session_subagent_list` 再补两块（2026-11-30，承 20261130-003）：① 子代理行新增 `hasChildren`（来自 `listDescendants` 的 catalog 行）；

② `kind === 'diagnostic'` 的分支作为单独一行输出（`diagnostic` = corrupt / unsupported / unavailable，只带 sessionId / ref / path / depth，不冒充正常子代理）；

行的 required 改为 `['sessionId','ref']`，`running/live/blank` 变成可选。实测本会话子代理带 `hasChildren: false`；diagnostic 行由单测覆盖（模拟 corrupt 行）。单测 74 项全过。

<!-- 20261130-005 -->

## session_create 新增 parent_session_id（2026-11-…

`session_create` 新增 `parent_session_id`（2026-11-30）：给出时**不建普通会话**，而是在该会话下派生一个子代理——`ctx.get('subagents').startActivation({ provider: 'spawn', label: title|preview(text), prompt: [{type:'text',text}], parent: <父 Agent>, signal, delivery: 'parent', agentPreset, agentOptions: {provider, model, reasoningEffort} })`；

父会话若未加载会先 `sessionController.resolveAgent` 恢复（结果带 `parentResumed`）。约束：`text` 必填（子代理的初始任务）；`permission` 不允许（继承父会话模式，结果里 `permission` 报父会话的 mode）；

`callback` 不允许（结果投递给父会话）；仍需一次创建授权；父会话归档/跨工作区会被拒。返回 `{ mode: 'subagent', sessionId: <childId>, parentSessionId, name?, parentResumed, ... }`；

普通创建的分支新增 `mode: 'session'`。

实测：在 `session-51c50d4a…` 下创建子代理 `60aa5fcd…`（name agent-2、label 'audit worker'），子代理回复 CHILD-CREATED，`session_subagent_list` 列出它（depth 1、continuable）。单测 76 项全过。

注意：子代理的结果走 DSH 的 parent-delivery 通知；`session_wait` 读它的日志可能拿不到（实测 produced=false，但完成通知里有正文）。

<!-- 20261130-006 -->

## Session Utils 两项改动（2026-11-30，承 20261130-005）…

Session Utils 两项改动（2026-11-30，承 20261130-005）：① `session_create` 的 `parent_session_id` 现在接受 `<父>/<子代理>` 形式——新子代理的父就是**那个子代理**（孙代理）；

`resolveSessionRef` 已校验归属，另外子代理父会话必须先 live（`ctx.agents.get(id)` 存在）否则在**审批之前**直接报 `Subagent … is not running`（controller 无法恢复子代理）。

② `session_self_id` 改名为 `session_info`：不填 `session_id` 返回调用方自己（子代理拿到自己的数据，不是父会话的）；可传任意 id 或 `<父>/<子>`。

返回：id/title/workspace/cwd/self/running/live/blank/archived/readable/createdAt/updatedAt/parentSessionId/origin/delegationDepth/agentPreset/isSeeded/workspaceMatches、`stats`（events/firstSeq/lastSeq/firstTime/lastTime/turns/assistantMessages/userMessages/toolCalls/toolResults/textChars）、`eventTypes`（按类型计数）、`subagent`（父 id/path/name/label/mode/activity/depth/hasChildren）。

### 踩坑

output schema 里 `additionalProperties` 只能是布尔值，写成 schema 对象会让插件激活失败（`JsonSchemaError: schema.properties.eventTypes.additionalProperties must be a boolean`），改成 `additionalProperties: true`。

实测：本会话 9039 events / 36 turns / 1129 assistant / 115 user / 1457 tool calls；

子代理 `60aa5fcd…` 返回 parentSessionId、origin subagent、subagent.path=agent-2、label=audit worker；对冷子代理建孙代理被拒。单测 79 项全过。

<!-- 20261130-007 -->

## Session Utils 寻址扩展（2026-11-30，承 20261130-006）…

Session Utils 寻址扩展（2026-11-30，承 20261130-006）：① `splitSessionRef` 改成按 `/` 分段：**嵌套**（`root/child/grand`）逐段校验每段的 `parentSession` 等于上一段；

**平铺**（`root/descendant`）用 `isDescendantOf`（沿 `parentSession` 向上走，最多 16 层）校验后代确实在根的树下。② 命名空间：`stripSessionNamespace` 接受可选 `<ns>:`，无前缀默认 `local`；

`SESSION_NAMESPACES = new Set(['local'])`，其它前缀报 `Unsupported Session namespace … (remote namespaces are a future extension)`——这是后续接远程命名空间的扩展点。

`session_info` 结果新增 `namespace: 'local'`（以及 header.createdAt 兜底）。实测：`local:session-51c…` 与 `local:session-51c…/60aa5fcd…` 均命中，`remote:` 被拒；

`session_info` 本会话 9269 events / 37 turns / 1153 assistant / 1491 tool calls。单测 81 项全过。

<!-- 20261130-008 -->

## Session Utils 插件封面（2026-11-30）…

Session Utils 插件封面（2026-11-30）：`docs/preview.svg` 640×300、透明底、无文字，主体是一个浅色窗口卡片：左侧会话树（根节点是终端 `›` 提示符，两条分支，一条高亮的根→子→孙路径收在虚线选中环里），右侧四行工具面板（列表/搜索/发送/fork）。

配色 #2f5fc4 + #27a06a，描边克制，亮/暗底都可读。

接入：`locale/en.json` 与 `locale/zh.json` 的 `meta.detail` 分别指向 `docs/DETAIL.md` / `docs/DETAIL.zh.md`（正文只有一行带 alt 的图片引用，共用同一 SVG），`package.json` files 加 `docs`，并更新了两份 locale 的 `meta.description`（14 个工具、子代理寻址、local: 命名空间）。

验证：插件详情页（设置 → 插件 → 会话工具）实际渲染 640×300 封面（`/api/plugin-manager/detail-file` 返回 naturalWidth 640），截图 `screenshots/plugin-detail.png`；亮色页面与暗色画布均检查。

提交 `docs: add the plugin cover …`。

<!-- 20261130-009 -->

## Session Utils 公开发布（2026-11-30）…

Session Utils 公开发布（2026-11-30）：仓库 https://github.com/qeggs-dev/dsh-session-utils（public，main），包名改为 `@qeggs-dev/dsh-session-utils`（package.json / cordis.patch.yml / client.js id / host.js 注释 / README 全部同步）。

发布前清理：README 里的 `〈项目目录〉/…` 安装路径改成 `install_bundle` 填 `github:qeggs-dev/dsh-session-utils`；删除 `@local/dsh-session-bridge` 替代说明；

`@local/dsh-tool-sleep` / `@local/dsh-job-wait` 改成“发布 sleepControl / waitControl 服务的插件”；

移掉 `private`，加 MIT LICENSE、author、repository、bugs、homepage、keywords、.gitignore；README 加英文摘要、工具数 10→14、许可证段。

运行时源码（host/search/search-worker/client）无真实路径/端口/会话 id/MEMORY.db 引用；测试里的 `〈项目目录〉/demo` 是合成 fixture。

本机 Git 凭据：GCM 账号 qeggs-dev，但 push 必须用系统 OpenSSH（`git config core.sshCommand 〈系统目录〉/System32/OpenSSH/ssh.exe`，〈用户目录〉/.ssh/config 走 ssh.github.com:443），Git 自带 msys sh 在沙箱里报 named pipe Win32 error 5。

验证：`install_bundle github:qeggs-dev/dsh-session-utils` 成功拉取并激活，随后恢复本地 link 安装；单测 76 项仍全过。

<!-- 20261130-012 -->

## Session Utils 命名空间提供方（2026-11-30）…

Session Utils 命名空间提供方（2026-11-30）：新增 `providers.js` —— `createSessionProviderRegistry()`（`register(namespace, provider, { title })` 返回 `{ namespace, title, capabilities }`，校验名字、必填 `resolve`、拒绝重复；

`get/has/list/namespaces/unregister`）、`splitNamespacedRef(raw)`（无前缀默认 `local`，大小写归一）、`PROVIDER_OPERATIONS`（exists/info/list/subagents/search/create/rename/send/wait/fork/archive/move/cancelSleep/cancelWait）。

host.js 里 `ctx.provide('sessionProviders', registry)`；`resolveSessionRef` 按命名空间分发：local 走原嵌套/平铺解析，其它调 `provider.resolve(ref)`；

每个接受 `session_id` 的工具在解析前先 `remoteTarget(ref, op)`，非 local 直接调 provider 的独立方法（参数是 `{ ...input, sessionId }`，返回值按工具 schema）；

`session_create` 按 `parent_session_id` 分发 `create`；`session_list`/`session_search` 目前仅本地。

插件尾部注册内置 `local` provider（title `This machine`），每个操作委托给 `runLocalTool`（用 registerTool 时缓存的 definitions 调用自己的工具）。文档 `docs/providers.md`（接口表+示例）。

测试：host 85、providers 4、search 12 全过；实测 `remote:abc` 报 `Unsupported Session namespace "remote": registered namespaces are local.`，本地 `session_info` 正常。

提交 `8c1d65f` 已推送。

<!-- 20261130-013 -->

## Session Utils 设置页（2026-11-30）…

Session Utils 设置页（2026-11-30）：客户端在 `settings.section` 注册 id `session-utils`、order 22，页面横向三个标签（权限 / 提供方 / 关于）。

权限页列出**全部 15 个工具**，默认读工具不审批、写工具（create/send/title/cancel_sleep/cancel_wait/archive/fork/move）审批；切换后保存，写工具关闭=不弹，读工具打开=每次弹。

Host 侧：`approvalOverrides` Map（每工具布尔），`requiresApproval()`（缺省=写工具 true、读 false），`authorizeWrite` 与新的 `authorizeRead` 都走 `requestApproval`；

读工具 6 个已插入 `authorizeRead`。

持久化：因 `settings.describe()` 不投影 bundle include 行（写不进去），改成 profile 下的 `session-utils.json`（目录优先 `DSH_PROFILE_DIR`，否则 `settings.prepareDocument()` 的 dirname），字段 `{ approval: {tool: bool} }`，兼容旧 `approvalSkips`。

HTTP：`/session-utils/api/token|state|approval|providers/remove`，带 `x-dsh-session-utils` per-process token + connection admission，Origin 校验；

提供方页可列出并移除非 local 命名空间。另外给 host 加了 `export const Config`（schemastery 从 installation 解析）+ `approvalSkips`/`approvalForce` 兼容字段；测试把 `DSH_PROFILE_DIR` 指到临时目录隔离。

实测：设置导航出现「会话工具」，三标签渲染，权限页 15 行（8 ask / 7 off），`POST approval {session_info:true, session_create:false}` 返回 200 且状态一致，文件写入正确；提供方页显示 local（14 能力）。

工具总数从 14 修正为 15（README 徽章、locale 描述、install.md），单测 88 项全过，提交 68da3de 已推。
