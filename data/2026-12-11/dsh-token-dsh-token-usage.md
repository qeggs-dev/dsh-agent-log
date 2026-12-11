<!-- 20261211-007 -->

## 修正 dsh-token-usage 循环节：纯周期长度 + 可拖拽时间轴 + 列表编辑

用户否定了 20261210-006 的「绝对起止时间窗口」循环节设计（"循环节写的不对，而且 UI 有些离谱"），明确正确模型：

1) 先选时间长度：前面数字，后面单位（月/日/时/分/秒），时间轴就变成该长度；
2) 循环节内有多个竖线滑块，可拖动粗略调整；下方列表精确修改，列表高度不超过半个设置页，超出内部滚动；
3) 不能把年写进循环节：单位最高到月（"循环节如果包含了年，那么它就永远只会运行一次"），年不是单位；
4) 循环节向前向后永久循环，即"每分钟/每两分钟/每天/每月"这种纯周期，不绑定开始日期。

### 重做为

每个模型最多一个模型级循环（不是多个 schedule），存 model_cycle(model PK, unit, count, updated_at) + cycle_segments(model, position REAL, prices..., PK(model,position))，SCHEMA_VERSION=3，删除旧的 model_schedules/schedule_segments；

位置改为循环内比例 [0,1)，0 为头部必填且不可删，后一段从该位置生效到下一段或周期末，再下一次重复回到头部。单位 second/minute/hour/day/month，month 1..12，其它单位总长 ≤366 天。

### phase

固定单位以本地 1970-01-01 00:00 为锚做正负取模；月按本地日历月块（count 个月一块），因此过去与未来都循环。费用按每次请求自身时间解析 phase 后取段价，无循环或头段为 0 时回退基础单价。

### UI

PricingPanel 展开后是 CycleEditor —— 数量+单位选择、可拖动竖线时间轴（pointer capture、位置吸附 0.01%）、段列表（百分比输入 + 三个价格 + 删除，头部固定 0%）、添加时段按最大空隙插入；列表 maxHeight 45vh + overflowY auto。

折叠行徽标显示 "每{count}{unit} · {n} 段"。API 改为 POST /cycles/save（整循环原子替换）与 /cycles/delete（按 model），report.byModel[].cycle = {unit,count,segments} 或 null。

测试 54 项全绿（pricing/store/report/client 重写），tool get_token_usage 重装后验证 ok、1203 会话、79917 次调用、3 个模型、cost 1159.30、currency ￥。

<!-- 20261211-009 -->

## dsh-token-usage 循环节 UI：钉子滑块、时间输入、彩色分段与网格

用户看截图后对循环节编辑器提了四点 UI 修正，均已实现：

1) 拖动点移到竖线顶部、改小、做成钉子头：pin 为 9×9、圆角 4、位于 top:3px，线本身是钉身，不再用轨道中间的大圆点。
2) 位置改为直接输入时间点，不再输入百分比：新增 formatPhaseInput/parsePhaseInput/PhaseInput。固定单位显示 [Nd ]HH:MM:SS（支持 HH:MM:SS、MM:SS、1d 06:00:00）；月循环显示「日 HH:MM:SS」（按当前月块天数换算比例）；输入时实时解析，非法值失焦回退。头部显示 00:00:00 且提示改为「固定不可删」。
3) 每条竖线分配不同淡色（OKLCH 70% 0.11，色相环 210/150/35/285/0/180/320/95），竖线后方到下一段的区间用同色 20% 透明填充；列表每行加同色小方块。
4) 时间轴加 5% 间隔的 19 条细网格线，避免大片空白。

### 实现位置

client.js 的 CYCLE_HUES/cycleColor/cycleBand、currentMonthBlock、formatPhaseInput/parsePhaseInput/PhaseInput、CycleTimeline（bands→ticks→lines，data-role=band/tick/line/pin）、CycleEditor 行改为 PhaseInput + 色块；

样式新增 timelineBand/timelineTick/timelinePin/colorDot/timeInput，删除旧 timelineHandle。测试增至 55 项（新增时间解析、月块换算、band/tick/pin 结构断言），全绿；已重新构建并重装。

<!-- 20261211-011 -->

## dsh-token-usage 定价改为整数毫秒（schema v4 + 迁移）

用户建议「优先用整数算」，据此把循环节定价从浮点比例彻底改成整数毫秒：

1) 存储：cycle_segments 由 position REAL 改为 offset_ms INTEGER（主键 model,offset_ms），schema v4；SCHEMA_VERSION=4。旧 v3 的 position 表在 openStore 时自动迁移（ALTER 改名→按 unit/count 换算为整数毫秒→删旧表），月按 31 天近似；迁移有单测覆盖。
2) 引擎：cyclePhase 改为 cycleOffsetMs(time, unit, count) 返回整数毫秒。固定单位用本地 1970-01-01 锚点做取模；月从本地月块起点算纯毫秒距离，段偏移可超过短月长度（该月不触发），不再有比例换算。segmentAt 直接比较 offsetMs。
3) 校验：offsetMs 必须是非负整数且小于周期上限（月为 31 天×count，其它为 unitMs×count），0 为必填头段；接口/报告字段统一为 offsetMs。
4) UI：时间输入 parseOffsetInput 直接返回整数毫秒，formatOffsetInput 从毫秒反推时间；拖动时 fraction×可见跨度后 Math.round 成整数毫秒；setOffset 相邻约束 ±1ms；保存提交整数。这样 1 秒就是 1000，不再经过百分比/小数四舍五入，任何秒级值都能设置。
5) 测试：重写 pricing/store/report/client 断言为整数；新增 v3→v4 迁移测试；56 项全绿。已验证 import 成功（apply 阶段即 openStore + 迁移），重新构建 dist。
