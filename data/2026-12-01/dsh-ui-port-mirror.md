<!-- 20261201-002 -->

## 端口镜像局域网 API 失败的定位与修复

（用户报「局域网模式无法传递 API，如会话列表、模型列表」）：根因之一是**自签名证书页面在 Chromium/Edge 里属于 certificate-error origin，浏览器会拒收带 `Secure` 的 Cookie**——镜像给 `uipm_session` 加了 Secure，于是 Chrome 家族里会话根本存不下来（实测 `presence` 一直 401、`GET /` 回扫码壳页），而 DSH 自身的 cookie 是代理持有的、不受影响。

### 修法

`LanGate.cookieFor` 只在 `secureCookies === true`（即使用用户提供的 `tlsCertFile/tlsKeyFile`）时才加 Secure，自动生成的自签证书一律不加；其余属性（HttpOnly/SameSite=Lax/Path=// 2h）不变。

### 第二个改动

LAN 请求把 `Sec-Fetch-Site` 统一改写成 `same-origin`（Host/Origin 已重写成上游 authority，若保留浏览器的 cross-site/none 会让栅栏误判）。

### 第三个

内存环形缓冲记录最近 80 条 LAN API/升级请求（方法、路径、上游状态、浏览器 Origin、Sec-Fetch-Site），本机 `GET /ui-port-mirror/traffic` 可读，用于抓真实浏览器失败。

### 实测

修复前 Chromium 探针 `presence 401`、首页 9278 B（壳页）；修复后同一页面 `presence 200`、`GET /` 返回 60466 B 应用页，WSS 仍 101。`verify-gate.mjs` 现在记录 `secure=false`（自签模式预期）。

### 未完成

手头没有能稳定保留 Cookie 的自动化浏览器（Playwright 工具每次 load 换 context），真实 Firefox/Android 的 API 失败还需要用户重试后读 `/ui-port-mirror/traffic` 确认。

<!-- 20261201-003 -->

## 端口镜像 LAN 断点：请求都成功，故障在页面

用户手机（Firefox/160.0）打开 `/__mirror/diag` 输出：`presence=200`、`ws open`（`ws close code=1005` 是 diag 自己 close 的，不算失败）、`settings/describe`、`session/modelCatalog`、`agentPresets/list` 全部 200 且返回完整 JSON（modelCatalog 里有 provider/模型列表）。

traffic 日志也显示手机发起的 `session/modelCatalog`、`agentPresets/list`、`commands/list`、`session/create` 全 200。**结论：代理与 API 层没问题，问题在客户端页面（JS 异常或 UI 层拒收）**。

为此在注入脚本 `vendor/presence.js` 里加了页面错误上报：捕获 `window.onerror` 与 `unhandledrejection`，2 秒/20 条批量用 `sendBeacon` POST 到 `/__mirror/errors`（新端点，仅记录 type/message/source/line/stack，不含用户输入）；

Host 保留最近 50 条，本机 `GET /ui-port-mirror/client-errors` 读取。实测 POST 后能读回。

### 注意

每次 `set_plugin` 重载都会清空 sessions/devices，用户必须重扫；这也是反复测试的成本。另：`/__mirror/diag` 页面对未登录用户也可打开，但此时 WS 升级会被闸门 401，表现为「WS 连接失败」——诊断前必须先扫码进入。

<!-- 20261201-005 -->

## 端口镜像根因确认并修复：HTTP/1.1 单 host 6 连接上限，TLS 监听改 HTTP/2

用户先后提供两份 HAR，第二份显示：应用同时持有 6+ 条长连接（`/__mirror/presence`、`/plugins/events`、`/dsh-developer-console/events`、`/ui-restart/events`、`/ui-port-mirror/events` 以及若干长轮询），其余请求 `status=0` 长时间 pending（第一份 HAR 里 `blocked` 达 17–85 秒而 `wait≈0`），模型/会话/插件列表因此永远停在“正在刷新”；

切出去再回来会断开旧连接释放名额，所以第二次正常；桌面端走 IPC 不占 HTTP 连接，故不复现。

### 修法

TLS 监听改用 `http2.createSecureServer({allowHTTP1:true})`，只挂 `on('request')`（Node 兼容层会把 h2 stream 映射成同样的 req/res），`on('upgrade')` 继续服务 h1 WebSocket；

代理转发前过滤 `:` 开头的伪头，响应侧过滤 `connection/keep-alive/transfer-encoding/upgrade/proxy-connection`（h2 禁止这些 HTTP/1 专有头）。

### 关键坑

不能同时挂 `on('stream')` 再手写适配器——会与兼容层重复处理并把 `:path` 等伪头传给 `http.request`，直接抛 `ERR_INVALID_HTTP_TOKEN` 导致 DSH 加载崩溃（上次事故的原因）。

### 验证

mock 上游下 h2 GET/POST/SSE/10 并发全 200、h1 GET 200；

线上 `GET /` h1 与 h2 均 200（59877 B），h2 POST `/api/settings/describe` 返回正常 JSON，h1 WebSocket 升级仍 101 并收到 `$events` ready；浏览器实测 `nextHopProtocol` 全为 `h2`。

### 另修

每次请求重新读 `webServer.getOrigin()`（重启换端口后旧 origin 会让换 token 永远 502），`state` 增加 `mint`/`connectionReady` 便于诊断；HAK 文件不再纳入 git。
