<!-- 20261129-002 -->

## dsh-quick-restart 1.4.0（commit 30a5269 + 修正 4a98…

dsh-quick-restart 1.4.0（commit 30a5269 + 修正 4a98ef8，2026-11-29）新增只读工具 restart_request_list：列出所有挂起的 restart_dsh 调用（含卡在审批前的 awaiting-approval 阶段）及会话标题（sessionTitle，取不到时回退 cwd 目录名），每项含 sessionId/title/description/phase/startedAt。

实现为 src/restart-requests.js 的内存 registry：工具结束（成功/拒绝/取消）、agent/disposed、agent/status→idle、插件卸载时回收；

列表读取前 sweep 掉 agent 已不在/不再运行/超 12 小时的条目（运行中按 status 保留，不依赖 agent 对象同一性）。工具 description 必填（R-005），结果首行 Purpose:。相关纯模块有单测，全量 44/44 通过。
