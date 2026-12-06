<!-- 20261206-014 -->

## dsh-new-window 方案探针结论

# dsh-new-window 探针结论（2026-12-06）

### 目标插件

`dsh_plugins/dsh-new-window`，接口 `open({ page, window })` —— 传入页面 + 窗口属性（大小、是否有边框等），打开新窗口显示该页面。

用户追问"能不能用 Electron 的窗口接口""或者用 Playwright 驱动"，并指出源码部署的 WebUI 可能没有 Electron。

## 已实测事实（本机，DSH 0.2.2-rc.5 桌面版）

1. **Electron 窗口接口可行**：`DeepSeek Harness.exe <app目录>` 可作为独立 Electron 应用启动（**不要**设 `ELECTRON_RUN_AS_NODE`），自定义 main.js 里 `new BrowserWindow({...})` 能创建窗口；`width/height/x/y/frame/resizable/alwaysOnTop/title` 都是原生构造参数。不改 app.asar，integrity 不受影响。
   - 必须传可写的 `--user-data-dir`：不传时 Electron 在 `%APPDATA%` 建缓存失败（`Unable to move the cache: 拒绝访问`），进程可能立即退出。
   - `ELECTRON_RUN_AS_NODE=1` 会进 Node 模式，`require('electron')` 报 MODULE_NOT_FOUND（退出码 1）。
2. **Chromium `--app` 也可行**（全权限实测）：`msedge.exe --app=<url> --window-size=W,H --window-position=X,Y --user-data-dir=...`，不同页面各自独立进程与窗口，尺寸精确；`--use-frameless-window` 使窗口样式从 `0x16cf0000` 变 `0x0ecf0000`（去掉 `WS_CAPTION|WS_THICKFRAME`）。`--window-position` 与 `--window-size` 都生效。
3. **Playwright 在 DSH 沙箱内不可用**：`sync_playwright()` 启动时 `asyncio.create_subprocess_exec` → `CreateFile` `PermissionError [WinError 5]`（沙箱禁止命名管道，与 id:20261125-012 一致）。有头窗口只有在非沙箱环境 + 常驻控制器下才能开，不能作为主 provider。
4. **当前 DSH 会话继承受限令牌**：pwsh / ELECTRON_RUN_AS_NODE 子进程 / DSH 自身进程完整性级别均为 `S-1-16-257,268435456,...`（含 0x10000000，非标准值）。沙箱内：
   - pwsh 拉起 Edge `--app`：msedge 起不来窗口（`platform_channel.cc` 拒绝访问），枚举窗口 0；
   - 拉起 Electron 应用：launcher 立即退出，窗口 0；
   - 同样命令在 danger-full-access 下：窗口正常。
   → **"从插件拉起 GUI 子进程"在当前会话必然失败**，是环境问题，不是插件缺陷；普通安装的 DSH 宿主不是这个状态。

## 事故与教训

用 `--user-data-dir` 起第二个 Electron 实例做探针后，DSH 桌面 renderer 崩溃并弹出"应用无法启动或已意外停止"恢复对话框（`crash-*-renderer.log`）。

### 教训

**不要再起第二个 Electron 实例指向同一套 resources**；也不要 wide kill（`Get-Process 'DeepSeek Harness' | Kill` 连带杀掉宿主，run_code worker 退出）。

## 设计决定

- provider 链：`electron`（Desktop 首选，属性最全）→ `chromium --app`（无 Electron 的 Web UI 部署）→ `playwright`（可选，仅非沙箱）。
- 窗口属性模型对齐 Electron BrowserWindow 构造参数，纯函数归一化 + 单测。
- 页面统一由插件自带回环 HTTP 服务提供（token 保护），避开 file:// 与 Windows 命令行 32KB 限制；CSP 收紧到 self/data/inline，避免被当成带凭据的代理。
- 模型 tool、Host service、本地回环 URL 三个入口共用同一份 open 实现。

<!-- 20261206-016 -->

## dsh-new-window 落地状态与测试

# dsh-new-window 落地状态（2026-12-06）

工作区插件 `dsh_plugins/dsh-new-window`（独立 git 仓库，提交 d53de39，34 个文件，MIT / Qeggs）。

## 交付形状

- **接口**：`newWindow` Host 服务 + 5 个模型工具 + 插件自带回环页面服务，三入口共用 `lib/window-manager.js` 一份实现。
- **窗口 ID 即句柄**：`new_window` 返回 `windowId`；`new_window_console`（页面里执行 JS，返回 value/valueType/logs/error）、`new_window_control`（bounds/move/focus）、`new_window_list`、`new_window_close` 全部按 ID 寻址；未知/已关闭 ID 明确报错。
- **provider 链**：`electron`（独立 Electron 窗口 + 主进程 IPC 控制，属性最全）→ `chromium`（Edge/Chrome `--app` + CDP 控制）。没有 Electron 的 Web UI 部署走 chromium。
- **页面**：url / 本地 HTML / 内联 HTML，统一经回环服务（token + 严格 CSP）提供，避开 file:// 与 Windows 命令行 32KB 限制。
- **窗口属性**：对齐 Electron `BrowserWindow`（宽高、x/y、center、frame、resizable、alwaysOnTop、title、backgroundColor、zoomFactor、min/max 尺寸、opacity、skipTaskbar、fullscreen、useContentSize），纯函数归一化 + 范围校验。

## 测试与验证

- `npm test`：**66 项全部通过**（core 37 / control 10 / host 5 / cdp 16），覆盖属性归一化、页面来源、provider 选择、页面服务、控制契约、管理器生命周期、工具与服务接线、CDP 端口解析/连接应答/超时/关闭。
- **未做端到端窗口验证**：当前 DSH 会话继承受限令牌（见 id:20261206-014），任何 GUI 子进程都起不来；真实开窗需在正常权限的 DSH 里按 `docs/verification.md` 第 3 步人工走一遍。
- 插件尚未安装进 profile（无 plugin_manager 工具）；安装走 Plugins 面板或 `install_bundle`。

## 设计取舍

- 不监听窗口标题/句柄（Chromium 窗口标题由页面覆盖），改为 provider 返回 control 句柄，生命周期靠 launcher 进程存活 + 控制调用超时。
- Electron 侧页面注入 console 转发 preload（不向页面暴露任何通道），执行走 `webContents.executeJavaScript`；Chromium 侧走 CDP `Runtime.evaluate`（`--remote-debugging-port=0` + `DevToolsActivePort`，只绑回环）。
- `chromiumArgv` 保持既有输出不变（core 测试断言它），调试端口在 provider `open()` 里追加。
- 已知限制：chromium 不能兑现 opacity / min-max 尺寸 / skipTaskbar，结果里写进 `limitations`；app 模式置顶无启动参数。
