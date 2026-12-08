<!-- 20261208-001 -->

## 插件梳理：停用 dsh-screenshot 与 dsh-tools-runas

2026-12-08 用户要求「先禁用第一档」。

经插件管理器 `setBundleEnabled`（POST /plugins-manager/enable，Origin dsh-app://app）停用两个仍在启用的冗余插件：`@local/dsh-screenshot`（与 `@local/dsh-image-utils` 注册同名 `capture_screen`；

image-utils 自述合并了截图/区域/差异三个插件）与 `@local/dsh-tools-runas`（全仓没有任何插件 inject `toolsRunAs`，只有调试探针 `runas_probe_*`，7 次调用全在 12-01）。

第一档其余 10 个（image-delta、dsh-image-region、dsh-session-package、dsh-scoped-session、dsh-session-bridge、dsh-agent-bus、dsh-todo-list、dsh-center-popup、dsh-persona-subagent、dsh-active-memory）此前已停用。

### 结果

profile `dsh.profile.bundles` 由 51 减到 49，`dependencies` 保留（可逆）；两个 `application: applied`（运行时热卸载，无需重启）；

`/plugins-manager/state` 回读两者 `enabled:false`，`dsh-image-utils` 仍 `enabled:true`。

### 证据基线

1083 个会话日志、94,857 次工具调用（2026-09-17…12-07）。备份 `D:\Projects\Deepseek_Harness_Workspace\.backup\profile-package-20261208-055310.json`；

### 回滚方式

对同一接口 POST 两个包名 + `enabled:true`，或恢复备份里的 bundles。第二档（preset-switch、environment-preset 等）本轮未动。
