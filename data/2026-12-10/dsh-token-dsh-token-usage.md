<!-- 20261210-002 -->

## 新增 dsh-token-usage：按模型定价的 Token 用量统计插件

新增 DSH 插件 `dsh-token-usage`（工作区 dsh_plugins/dsh-token-usage，独立 git 仓库，已装入 desktop profile 且 Host 半区热生效）。

### 目标

按会话（含全部子代理）统计 Token 用量，按模型分别设置「输入缓存命中 / 输入缓存未命中 / 输出」三个单价（每 M Token，币种任意、只做求和），统计一次后缓存，本地 SQLite 存储，设置页新增「用量统计」并有图标，支持导出 HTML/PNG，并提供 `get_token_usage` 工具按时间段读取。

### 实现

Host 模块 host/paths.js、events.js（解析 assistant/message 的 usage，并用 request/header 与 request/context 把模型名写到每次调用上；

cache 命中 = cacheReadTokens，未命中 = input + cacheWrite）、store.js（node:sqlite 三表：sessions 带 fingerprint、usage_calls 按 (session_id,seq) 主键、model_pricing，另加 meta）、scan.js（增量扫描：live 用内存日志指纹，cold 用 sessionPersistence 的 revision/eventCount/sizeBytes，未变不读）、report.js（纯聚合，含 byModel/byDay/byWorkspace/byRootSession/topSessions）、tool.js（必填 description、since/until 支持 ISO / 本地 YYYY-MM-DD（until 含当天）/ 毫秒字符串、refresh）、routes.js（/dsh-token-usage/api/report|scan|pricing|settings，读接口走 connection.requestRejection，写接口允许缺失/opaque Origin 但拒绝外部 http(s)）。

Client 注册 settings.section 与 settings.section.icon（同 id token-usage，order 23）：区间预设、KPI、每日堆叠柱图、按模型单价编辑、会话排行、工作区、HTML/PNG（canvas）导出。

测试 32 项全绿（node --test-isolation=none），含 node:vm + React shim 真实渲染 ReportContent 与设置页壳。

### 实测

安装后直接调用 get_token_usage(refresh) 扫描 1193 个会话、79229 次模型调用（1 个不可读），总量 23,055,269,397 tokens，命中率 98.4%；

区间 2026-12-01..2026-12-10 命中 8,197 次调用、10 个 day 桶，缓存读取 284ms。模型归因见 deepseek-flash / deepseek-v4-flash / deepseek-v4.1-flash。

### 安装办法

plugins-manager 的 POST /plugins-manager/import-path（本机回环、不带 Origin 头可通过它的 sameOriginOnly），delete → import-path 可换模块代；本会话内多次实测 Host 新代码即时生效，无需重启 DSH。

### 未完成

设置页的实机视觉验证（浅/深色、图表、导出）尚未做——本会话所有审批请求（含 developer_console / capture_screen / access_run）都无人应答，页面侧自动化与截图无法执行；已打开过的验证窗口 w1eb3d15 需关闭，sidebar 里有一个 np-81 验证标签页。

客户端插件是页面加载时组装的，用户刷新一次 DSH 页面后即可在设置里看到「用量统计」。

<!-- 20261210-003 -->

## dsh-token-usage 设置页拆成统计/排名/模型价格/导出四个标签页

按用户 2026-12-10 追加要求，把 dsh-token-usage 的设置页从单页拆成四个标签页（role=tablist，下划线选中态，沿用宿主设置页的标签样式）：
- `统计`：KPI 行（总量 / 命中 / 未命中 / 输出 / 命中率 / 费用）、每日堆叠柱图、多工作区时的工作区表；
- `排名`：按会话聚合并排序，默认总 Token 降序，可切换按费用 / 按调用次数；子代理带徽标；Host 报表 topN 提高到 50（工具的默认仍是 20）；
- `模型价格`：只列已用过的模型（report.byModel），每个模型三档单价 + 币种输入，保存走 /dsh-token-usage/api/pricing 与 /settings；
- `导出`：区间摘要 + HTML / PNG 两个导出按钮（原来放在工具栏）。
区间预设、重新统计、上次统计时间保留在标签页上方的共享工具栏。设置组件外面加了 error boundary（R-069），渲染失败时把 stack 显示在面板里并写到 window.__DSH_TOKEN_USAGE_LAST_ERROR__，避免只留空白。测试仍用 node:vm + React shim 真实渲染四个面板与设置页壳，容器补了 class component 支持，现共 38 项全绿。已 delete → import-path 重装，Host 半区即时生效；客户端半区需刷新页面后才会重建。

<!-- 20261210-004 -->

## dsh-token-usage 超时排查（扫描 stat 拖慢）与模型价格页纠正

用户 2026-12-10 追问「代码是不是有超时」，并纠正「模型价格」标签页：它只应是单价输入框（每个已用模型的缓存命中 / 未命中 / 输出单价），用 Token 用量 × 单价做价格对比；「每个模型吃了多少」属于「排名」标签页，不该在价格页展示。

一、超时排查结论（实测）：
- 插件里唯一的显式超时是 `get_token_usage` 的 `timeoutMs: 600000`；首次全量扫描实测 356 秒（1194 会话 / 79229 次调用），接近 10 分钟上限；
- 真正的「卡住」在增量重扫：原实现对每个会话都调用一次 `sessionPersistence.stat`（1193 次），实测把一次 refresh 拖到后台（>120 秒），页面上点「重新统计」看起来像超时/卡死；
- 修复：① `sessionController.list` 已带 `updatedAt`，若与缓存行的 updated_at 相同、会话未在运行且上次可读，则直接复用，连 stat 都不做（实测 1192 复用 + 1 重扫，耗时 2.8 秒）；② `Scanner.run` 在已有扫描进行中时 await 同一个 promise，不再返回半成品；③ 新增 GET `/dsh-token-usage/api/scan` 轻量状态接口，页面扫描期间只轮询它（900ms），结束后再拉一次完整报表，不再每秒重算 7.9 万行；④ 首次扫描每个会话完成即落库，工具超时也不会丢掉已完成部分。

二、UI 纠正：
- `模型价格`：表格只保留「模型 / 费用 / 命中价 / 未命中价 / 输出价」，去掉调用数与三列 Token 用量；增加 `priceFillHint` 明确「只填单价，费用 = 用量 × 单价」；
- `排名`：会话排行下方新增「模型用量」表（调用数 / 命中 / 未命中 / 输出 / 总量 / 费用），承接每个模型的消耗展示；
- 测试随改动更新，38 项全绿；已 delete → import-path 重装，Host 半区即时生效，实测 refresh 2.8 秒。

<!-- 20261210-005 -->

## dsh-token-usage 排名与价格改为紧凑行 + 点击展开，解决溢出

按用户 2026-12-10 追加要求解决设置页元素过长溢出：`排名` 的列表每行只显示一个指标——默认「总 Token」，设置过价格后可在「总 Token / 总费用」之间切换；

行内不再堆调用数、命中/未命中/输出等列，点击行原地展开详情（工作区、调用、命中、未命中、输出、总量、费用、会话 ID，路径与 ID 用 overflow-wrap:anywhere 换行）。同一标签页里的「模型用量」表也改成同样的紧凑行 + 点击展开。

"模型设置"（模型价格）同样紧凑：每行只显示模型名 + 当前费用（未设价显示「未设置」）+ 展开箭头，点击展开后在自适应网格（repeat(auto-fit,minmax(130px,1fr))，max 520px）里填三个单价，保存仍是整表保存。

### 实现要点

折叠行用 `grid-template-columns: minmax(0,1fr) 112px 16px`，标题 `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`，整行 role=button + aria-expanded + Enter/Space 切换；

展开区用 `minmax(0,1fr)` 的 dl 网格与 `overflow-wrap:anywhere`，价格输入 `box-sizing:border-box; width:100%`，避免任何一列把设置列撑宽。测试更新为 38 项全绿（含「未设价时不出现费用切换」「折叠行不渲染单价输入」）。

已 delete → import-path 重装，工具实测正常；客户端仍需刷新页面。

<!-- 20261210-006 -->

## dsh-token-usage 支持按时段（循环节）定价

按用户 2026-12-10 要求，dsh-token-usage 增加「同一模型在不同时间的不同定价」，以每次请求的发起时间（assistant/message 事件的 time）为基准。

语义（按用户「循环节」描述实现）：每个模型可定义多个**循环节**（cycle），循环节是半开区间 [start, end)，长度即周期，从 start 起无限重复。节内用「偏移量」定位价格段：偏移 0 是头部默认段（建节时用该模型当前基础单价自动生成，不能删除）；中间的段自其偏移起改价，直到下一个段或本节结束；

下一轮重复重新回到头部价。请求时间落在某个循环节时，用 (time - cycleStart) mod period 找最后一个 offset ≤ phase 的段；早于所有循环节时用基础单价；多个循环节时取 cycleStart 最大且 ≤ time 的那个（新的覆盖旧的）。

价格段/循环节都只存起点偏移，所以日、周、月循环都成立。

### 约束

循环节长度 1 秒到 32 天（允许月，不允许年）；段偏移必须是整数毫秒且落在 [0, period) 内、唯一；时间输入用带秒的 datetime-local，按本地时间解析。

### 实现

新增 host/pricing.js（normalizeScheduleInput 校验、normalizeScheduleRow、segmentAt、createPriceResolver、hasConfiguredPrice）；

store 新增 model_schedules / schedule_segments 两表与 listSchedules/saveSchedule/deleteSchedule（事务内整节替换段）；

report.js 改为每次调用按 resolver 定价（byModel/byDay/byWorkspace/byRootSession/topSessions 与总费用都是时间正确的）；

routes 新增 POST /dsh-token-usage/api/schedules/save|delete，GET report 返回 schedules；工具 get_token_usage 照旧，byModel 增加 scheduleCount。

### Client

模型展开区新增「时段定价（循环节）」，可新增循环节（起点/终点带秒）、编辑头部与中间段三档单价、添加/删除段（删除循环节需二次点击），折叠行显示循环节数量徽标。测试增至 50 项全绿（pricing 解析/重复/覆盖、store 增删改、report 按调用时间计价、UI 编辑器渲染）。

已 delete → import-path 重装，工具实测正常；用户已通过 UI 设置过基础单价（货币 ￥，总费用约 1147）。
