<!-- 20261129-005 -->

## 决策（2026-11-29，做 workspace-skills 时用户选定）…

决策（2026-11-29，做 workspace-skills 时用户选定）：**点号命名的 skill 一律走插件自己的 skill 系统，不注册 DSH `ctx.skills`**。

理由：内置注册表、官方 `skill` 工具与 `/name` 手势都用 kebab-case 正则 `^[a-z0-9]+(-[a-z0-9]+)*$`，`a.b` 无法表示；用户原话「完全使用自己的 skill 系统，包括列出，查询(根据正则表达式搜索skill名字或内容)，读取都如此」。

落地形态：`workspace_skill_list` / `workspace_skill_search` / `workspace_skill_read` 三个工具扫描 `<cwd>/skills`，不往会话注入目录。若将来一定要让它们在官方目录可见，只能起扁平别名（点号→`-`），会与更多名字冲突，默认不做。

细节见 SEC:02 的 20261129-004。

<!-- 20261129-007 -->

## 规范正文改存 MEMORY.db 的 skills 表（schema v8）…

规范正文改存 MEMORY.db 的 skills 表（schema v8）：AGENTS.md 只保留每次必守的硬约束与读取入口，记忆系统的不变量/检索/查询配方/表结构/写入/维护，以及工作区约定、开发规范、删除与回收站、其他工作区，共 10 条正文以 id 索引存在 skills 表，磁盘上不再保留规范文件。

取用方式：SELECT id, title, summary FROM skills WHERE status='active' ORDER BY sort_order 列目录，再按 id 取 body。写入用 sqlite_exec，遵守 append-only（失效改 archived，不 DELETE）。

原因：用户 2026-11-29 要求「把所有内容全放在 DB 里面，新建一个 skills 表然后存放这些内容」。

<!-- 20261129-011 -->

## 决策/进展（2026-11-29，用户要求「新增功能，添加白名单…

决策/进展（2026-11-29，用户要求「新增功能，添加白名单：只有白名单里的工具可以被自动放行，其它工具仍然需要审批」；

随后澄清「白名单的作用域是单个会话，审批通过也是单个会话，设置页面应该是列出所有持有令牌的会话，点进去才进行详细配置的」「超时了会删除这个内容，不会持久化」）：`@local/session-access-token` 的白名单最终是**按会话、随授权生灭**的（提交 00ee763，remove_bundle + install_bundle 装入 desktop profile，application: applied）。

形态：settings.json 只存全局 `maxMinutes`（默认 360）；每条授权记录（lib/grants.js，仅进程内存）带自己的 `allowedTools`：新授权为空、替换授权时保留、到期/撤销时随记录一起删除、不写盘；

`lib/whitelist.js` 负责名字归一化与精确匹配，`lib/policy.js` 的 mayAutoApprove 用「该会话的白名单」，`lib/settings.js` 只读写上限。

设置页改为「会话列表 → 会话详情」：列表列出所有持有授权的会话（标题、剩余时间、原因、白名单数量、已自动通过次数，4 秒轮询），点开一行配置该会话的白名单（搜索/勾选/手动添加，最多 200 个）并可撤销；列表底部是全局上限。

Host 路由：GET /grants、POST /grant {sessionId, allowedTools}、POST /revoke、GET/POST /settings、GET /tools（全局视图 + 存活 Agent 视图并集，实测 150 个；否则 scoped 工具如 pwsh 不会出现在建议里）。

审批卡/结果/系统提示都写明「本会话白名单」。附带：originAllowed 按 R-067 放行 Origin 缺失/null/dsh-app；设置页与 chip 包错误边界（R-069）。

单测 33 条通过（node --test --test-isolation=none，含假 React 真实渲染 client.js：列表→详情→保存白名单→撤销、chip 显隐）。

验证：建 15 分钟授权（白名单空）→ 设置页列表出现该会话（标题/剩余/原因/白名单 0）→ 详情里配置 pwsh/developer_console/ui_restart 且勾选正确 → 带 danger-full-access 的 pwsh 无卡通过 → 详情点「撤销授权」后列表变空、/grants 返回 0、chip 消失；

到期走同一 prune 路径删除记录与白名单。旧版全局白名单条目已被本条取代。 2026-11-30 追加（用户问「白名单 AI 是可以申请的吧」）：get_access_token 增加可选参数 `allowedTools`（AI 提案），审批卡直接列出这份列表，批准即按此名单生效并替换本会话当前名单；

不传则新授权为空、替换授权保留原名单。AI 不能静默扩权：改名单要么走一次新的审批卡，要么由用户在设置页详情里改。提交 dee51f2，已 remove_bundle + install_bundle 生效；单测 35 条通过。

现场用 allowedTools:[ “pwsh” ] 建 5 分钟授权（未打开设置页配置），结果与系统提示都显示批准后的名单为 pwsh，带 danger-full-access 的 pwsh 无卡通过，随后撤销。
