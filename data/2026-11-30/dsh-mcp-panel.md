<!-- 20261130-015 -->

## MCP 面板插件开源为 dsh-mcp-panel 0.1.0

MCP 面板插件已开源为 **https://github.com/qeggs-dev/dsh-mcp-panel**（public，默认分支 `main`，首次推送 `dee17b3`，MIT、版权行 `Copyright (c) 2026 Qeggs`）：包名从 `@local/dsh-mcp-panel` 改为 **`@qeggs-dev/dsh-mcp-panel` 0.1.0**（author Qeggs，带 repository/bugs/homepage/keywords），改包名后必须 `remove_bundle` + `install_bundle`（行 id 仍是 `mcp-panel`，宿主里的模块名变了）；

仓库结构按 R-073 拆开——README 只留概览/能力/安装/文档索引/许可证，细节在 `docs/usage.md`��`docs/configuration.md`、`docs/boundaries.md`、`docs/verification.md`；

测试移到 `tests/patch-rows.test.mjs` 与 `tests/host-probe.mjs`（`npm test` 串跑，探针用临时 DSH_HOME，不碰真实选择）；新增 `.gitattributes`（`* text=auto eol=lf`）与 `LICENSE`。

推送通道完全走 R-064 的 SSH（`git@github.com:qeggs-dev/dsh-mcp-panel.git`，沙箱内 `git push` 一次成功，无需提权）；仓库描述与 topics 仍为空，需账号侧填。

 **改名后的真 bug（2026-11-30 用户报 "loaded without registering @qeggs-dev/dsh-mcp-panel"）**：包名改成 `@qeggs-dev/...` 时漏了 `client.js` 第一行的 `__ModuleLoader__.load({ id: "@local/dsh-mcp-panel" })`——加载器要求注册 id **等于包名**，于是浏览器侧整块 client 半加载失败（设置页那一节直接消失，宿主半与工具仍正常，容易误判成「设置页坏了」）。

修法：client id 同步改名；

并加 `tests/manifest.test.mjs` 做防回归——断言 package.json `name` == client.js 注册 id == cordis.patch.yml 的行 `name`、行 id 不撞官方 `mcp-manager`、`author` 必须是 `Qeggs`，且放在 `npm test` 第一位。

改完仍要 `remove_bundle` + `install_bundle` 换宿主模块代；验证点是客户端 slot 里 `mcp-panel` occupant 存在且 `active: true`（不是只看 `/mcp-panel/state` 200）。提交 `59509b6`。
