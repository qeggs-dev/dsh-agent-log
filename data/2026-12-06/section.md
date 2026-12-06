<!-- 20261206-001 -->

## DSH-SSH 的「每个目标自带审批开关」（2026-12-06…

DSH-SSH 的「每个目标自带审批开关」（2026-12-06 用户要求，为了以后复用）：hosts.json 的条目新增 `approval` 字段，取值 `ask`（默认，每一步都弹卡）或 `skip`（该目标上的步骤不再弹审批卡）。

设置页「SSH → 目标」每行有「审批：开 / 关」按钮：**关闭需要两次点击**（第一次变成「确认关闭」，第二次才提交 `POST /dsh-ssh/hosts/approval`），**打开是一次点击**；改完提示「已关闭/已重新打开 {item} 的每步审批」。

开关保存在条目里（旧条目读出 `ask`），`ssh_list` / `ssh_connections` 会返回 `approval`，`ssh_shell` / `ssh_file` / `ssh_read` / `ssh_edit` / `ssh_write` / `ssh_copy` / `ssh_tunnel` / `ssh_session` 的所有 per-step 审批点都把 `connection` 传给 `requireApproval`，由它在 `connection.approval === "skip"` 时直接放行；

模式在**连接建立时**从条目复制，所以切换后要重新 link 才生效。`rememberTarget` 会保留已有条目的设置，`ssh_fork` 复制源条目的设置。

### 测试

24 单测 + 45 实测（含「skip 时 approvals 计数不增加」「改回 ask 后恢复弹卡」「坏值 400 / 未知条目 404」）。提交 34840ac。

<!-- 20261206-004 -->

## 决策/进展（2026-12-06，用户要求「新增工具 access_run

传入一个列表，列表里有多个工具和参数，这些工具在调用时只需要 access_run 的这一次审查（可以理解为组合任务）」）：`@local/session-access-token` 新增 `access_run`（提交 fec9a45，remove_bundle + install_bundle 生效，无需重启）。

### 形态

参数 `description` + `steps: [{tool, arguments}]`（≤8 步、参数总大小 ≤64KB）；`lib/batch.js` 负责步骤校验、卡片预览、嵌套审批匹配（callId + 会话；无 callId 的工具内部询问按会话 + 工具名）与结果截断；

`access_run` 自己走一次 `ctx.approval.request`（卡片列出每步工具与参数预览，`callId` 关联），批准后用 `ctx.tools.execute` 顺序执行，每步把临时 callId 注册进 batch registry，`approval/request` 监听器把嵌套审批作为批处理的一部分放行；

首个失败即停；`access_run` 与 `get_access_token` 不能作为步骤；未知或当前会话不可见的工具在弹卡前报错；会话授权白名单永不自动放行 `access_run`（监听器里显式排除）；

`danger-full-access` 会话按权限授权、不弹卡（结果 `approvedBy: "permission"`）。

嵌套调用不写各自的 `tool/call`/`tool/result` 事件（调用 `ctx.tools.execute` 时不传 `log`），这次 `access_run` 的调用与结果就是持久记录，嵌套审批仍记录 `approval/asked`+`approval/decided`。

单测 50 条通过（新增 `test/batch.test.mjs` 10 条：校验/排除/大小、预览、registry 匹配与计数、结果提取与截断）。

### 现场

一个两步批处理（带 danger-full-access 的 pwsh + read）只用一张审批卡跑完，嵌套 pwsh 没有二次弹卡；`get_access_token` 与不存在的工具作为步骤都在弹卡前报错。

 2026-12-06 追加（用户要求「还有，支持一下 PTC」）：`access_run` 支持 PTC / Code Mode。

### 问题

PTC executor 的 pipeline 只接受嵌套的 `run_code` 直接调用（`reject(name, nested)`），所以 `access_run` 内部的 `ctx.tools.execute` 在 PTC 会话里会派发失败。

### 修法

新增 `lib/native-pipeline.js`，从运行中安装（`DSH_INSTALL_DIR`，打包场景回退 `process.resourcesPath/app.asar/dsh/...`）解析 `@deepseek-ai/dsh-tools/pipeline`，构造与 native executor 相同的 `ToolExecutionPipeline`，用 `executeToolBatch` 执行每个步骤；

解析失败才回退 `ctx.tools.execute`。这样审批/守卫/pre-execute/参数校验与普通会话一致，且不依赖会话当前 executor。提交 61a5201；单测 54 条通过（新增 `test/native-pipeline.test.mjs` 4 条）。

### 现场

在 PTC 会话的 `run_code` 里调用 `tools.access_run`，一个两步批处理（带 danger-full-access 的 pwsh + read）只弹一张卡，嵌套 pwsh 没有二次弹卡，结果正常跨 PTC 桥返回。

### 注意

PTC 预设下 `plugin_manager` 不在工具/SDK 绑定里，加载 Host 插件改动只能 `restart_dsh`（本次重启一次；PTC 覆盖层由 readable-preset 在重启后重新应用）。

 2026-12-06 追加（用户报「工具撤销没有真的让它撤销」）：服务端 `revoke_access_token` 本身是好的——撤销后 `pwsh` 的提权审批会重新弹卡（用户点的那张卡就是它），系统提示里的授权上下文也立即消失。

真正的问题是客户端 chip：持有授权后完全停止轮询，宿主侧（工具）撤销没有客户端事件，chip 会一直显示到本地倒计时到期。

### 修法

chip 在可见页面里未持授权 3 秒发现轮询、持授权每 10 秒做一次校准读（`ACTIVE_POLL_MS`），读到 inactive 立即清掉并恢复发现轮询；本地倒计时仍负责文字。改 `client.js` + 更新单测（54 条通过），提交 88d12b2；

### 现场复验

chip 显示「自动审批 02:48」→ `revoke_access_token` → 11 秒后 composer 里 chip 消失。`ui_restart` 会超时但页面确实重载（本次重载后落到了另一个会话，再切回本会话即可）。

<!-- 20261206-008 -->

## README 只做入口、细节进 docs；DSH 插件另加 SKILL.md

任意项目的 README 只作为入口页：定位、特性、安装、快速开始、文档索引、环境要求；详细内容（工具、设置、API、开发等）放 `docs/` 分页，并在 README 建可解析的索引。

DSH 插件仓库还必须在根目录提供 `SKILL.md`（frontmatter name/description + 安装与验收步骤），并按 skill bundle 打包。存量仓库下次触碰时顺手拆分即可，不强制一次性返工。

<!-- 20261206-009 -->

## 设置页必须沿用宿主设置页的视觉与控件

写设置页面之前先看宿主/项目已有的设置页：沿用分区结构、间距、字号、控件样式和配色 token，不要自造一套视觉。DSH 插件通过 `settings.section` 注册，配色走宿主主题 token，改完在浅色与深色下各看一次。

<!-- 20261206-010 -->

## 设置页标签页必须带图标

每个设置标签页/分区入口都要有图标。DSH 插件注册 `settings.section` 时同时注册 `settings.section.icon`（同 id），用 16×16、`stroke=currentColor` 的单色 SVG，风格与宿主现有设置页一致；没有图标的分区视为未完成。

<!-- 20261206-011 -->

## 默认以 GitHub 公开为开发基线

除非用户明确说不会公开，所有仓库默认按「将提交到 GitHub 并可能公开」的基线开发：不写入本机路径/用户名/会话 id/凭据（R-081）；README 只做入口、细节进 `docs/`（R-082）；DSH 插件带 `SKILL.md` 与 skill bundle；

补 `.gitignore`、MIT LICENSE（署名 Qeggs，R-072）和 package.json 的 author/license/keywords；有远端且用户未反对时尽早提交并推送。

<!-- 20261206-012 -->

## 工作区根目录整理与 _archive 约定

2026-12-06 整理工作区根目录：散落文件 40+ → 12，只留入口与运行必需（`AGENTS.md`、`.env`、`dsh_starter.py`、启动/venv 批处理、`super_workspace.json`、`MEMORY.db`）。

根级旧产物按类归入 `_archive/`：`bundles/`（插件与工具 zip）、`docs/`（workspace-docs 全文/速查、mod-audit、session-utils 简报）、`shots/`（卡片测试截图）、`web/`（repeater / vector-arith 页面）、`probes/`（qqbot 探针与原始流、dslike 效果校验）、`out-20261007/`（旧图标与预设产出）、`scratch-20261206/`（`_inspect`、`_prompt-lab`、`dsh-scratch3`、`dsh-window-state`、`scratch`、`experiments`、`go-probe`、`tmp`）。

`procwatch.ps1`、`fetch_urls.py`、`net_console.py`、`net-requirements.txt` 移入 `tools/`。

一次性清理 31 项进回收站（145.5 MB）：根 `__pycache__`、9 个空 `pip-*` 目录、`.tmp_pip_test`、11 个 `.tmp-*` 一次性目录、空 `dsh-window-keeper`、旧 `.venv-monitor`、`.dsh-active-memory`、`traceback/`、8 MB `payload.bin`、`debug.log`、`procwatch.log`、`dsh_starter.py.orig`。

### 未动

项目目录、`dsh_plugins/`、工具链与缓存点目录（`.npm-cache`、`.pnpm-store`、`.go*`、`.cargo-*`、`.gradle-home`、`.toolchain`、`.venv`）、`envs/`（VES 以 cwd/envs 为基目录）、`logs/`、`screenshots/`、`MEMORYS_ATTACHMENTS/`、`.backup/`（署名重写前 40 个 bundle）。

后续整理沿用同一分法，删除仍走 `trash`。
