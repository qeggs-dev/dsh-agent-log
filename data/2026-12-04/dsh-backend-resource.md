<!-- 20261204-001 -->

## backend-resource 开源到 qeggs-dev

**backend-resource 开源为 https://github.com/qeggs-dev/dsh-backend-resource**（public，默认分支 main；

### 两次提交

`f4fa55a` 预 git 基线 + `4f492d3` 发布提交，作者均为 `Qeggs <get_boot@outlook.com>`，MIT，版权行 Copyright (c) 2026 Qeggs）。

包名从 `@local/backend-resource` 改为 **`@qeggs-dev/dsh-backend-resource` 1.0.0**，三处同步：`package.json`、`cordis.patch.yml` 的行 name、`client.js` 的 `__ModuleLoader__.load({ id })`（改名漏掉 loader id 就会报 “loaded without registering”）。

目录同时移到 `dsh_plugins/dsh-backend-resource`；

profile 里先 `remove_bundle @local/backend-resource` 再 `install_bundle` 新目录 → `application: applied`，行 id 仍是 `backend-resource`，客户端 slot `conversation.session.header.actions` 的 occupant 仍 active。

### 为发布补的合规改动

①读接口 `/backend-resource/state` 先问 `ctx.get('connection').requestRejection({ headers })`（裸 curl 得 401、页面自身 fetch 得 200），没有 connection 服务时退回 Origin 校验；

②写接口 `/backend-resource/cancel` 用 `writeOriginAllowed(origin, host)`（放行缺失 / `null` / 非 http(s) scheme，拒绝明确的外部 http(s) 源）+ 本激活期 token；

两者抽到 `lib/admission.js`、`lib/routes.js`。

③面板表面按 R-026 用 `--dsw-specific-menu` + `--dsw-menu-backdrop-filter` + `--dsw-elevation-panel`，边框 `--dsw-alias-border-l2`。

### 仓库结构

README 只放概览/能力/快速开始/安装/文档索引/许可证，细节在 `docs/{usage,configuration,boundaries,verification}.md`；

`lib/archive.js` 是自带 ustar+gzip 与 stored ZIP 写入器，`scripts/build-dist.mjs` 产出 `dist/qeggs-dev-dsh-backend-resource-1.0.0.tgz`（28,025 B，17 个文件，`package/` 前缀）与 `dist/dsh-backend-resource-1.0.0.zip`（33,204 B，含 SKILL.md / README / tgz），`dist/` 已 gitignore；

`SKILL.md` 是安装技能。

**测试 45/45 全绿**：`node --test --test-isolation=none "tests/*.test.mjs"`（`npm test` 同命令），覆盖 registry 语义、路由准入与取消、Origin 矩阵、tar/zip 字节、manifest 一致性（包名 = patch 行 = loader id）。

### 推送通道

SSH `git@github.com:qeggs-dev/dsh-backend-resource.git`，远端 main 与本地 HEAD 一致 `4f492d3`。

该目录属主是 `BUILTIN\Administrators`，git 报 dubious ownership，每条命令需带 `-c safe.directory=<POSIX 绝对路径>`（未改全局配置）。

### 线上验证

`sqlite_lifespan_control open MEMORY.db` 注册出资源（sessionId = 本会话），页面内 fetch 不带过滤看到 1 条、带别的 session 过滤看到 0 条——会话可见性符合设计；

点面板里的「关闭」后资源消失、chip 同时隐藏（写接口 token 路径与空态收起都走通）。

**面板配色已按 R-026 在亮/暗两套下实看**：亮色 computed `background rgba(252,253,254,0.7)` 即 `--dsw-specific-menu`、border `rgba(0,0,0,0.1)` 即 `--dsw-alias-border-l2`、`--dsw-elevation-panel` 解析出真实多层阴影；

深色下表面/描边/文字跟随主题，与宿主菜单观感一致（验收后已把外观恢复成「跟随系统」）。

### 未做

仓库 topics 为空（description 是用户自己在 GitHub 上填的）。
