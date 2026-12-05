<!-- 20261205-007 -->

## Session Utils 0.8.0 新增工作区级任务板 wo…

Session Utils 0.8.0 新增工作区级任务板 workspace_team_task_create/get/list/update（2026-12-05，本地提交，未 push）：按用户要求做内置 team_task_* 的工作区版本，让同工作区会话共享任务。

### 存储

`storageDomain` 域 `session_utils_workspace_tasks`（per-record，tables tasks/meta，backup-and-skip），键 `sha256(canonical lowercase path).slice(0,16)`，数据在 $DSH_HOME/storages，不进仓库；

与内置 team_task 完全独立。

### 字段

id(wt-000001)/subject/details/status/ownerId+ownerTitle/blockedBy/writeScopes/revision/createdAt/updatedAt/createdBy/updatedBy/deletedAt/deletedBy；

update 用 table.update 做 CAS；reassign 校验目标 session 同 cwd。工具注册**不能**用 ctx.inject(['storageDomain']) gate（服务已挂但回调未注册），改为顶层注册 + 执行时 requireStorageDomain()。

### 踩坑

①DSH 输出 schema 不支持 anyOf（只支持 type/oneOf/properties/required/additionalProperties/items/enum/const），会 JsonSchemaError 导致 apply 失败、整个插件不激活；

②zod/@deepseek-ai/dsh-storage-domain 需从 resources/app.asar/dsh/package.json 或 app.asar/package.json 用 createRequire 解析（DSH_INSTALL_DIR 在 Host 里为空）；

③Host 的 os.tmpdir() 与沙箱 %TEMP% 不同，诊断写 tmpdir。

设置页常规新增 workspaceTasksEnabled（关闭时四工具抛 TASK_DISABLED）、maxTasksPerBoard、maxSearchScan、maxUsageSessions，持久化 session-utils.json。

### 验证

创建 wt-000001、list 正常；子代理 board-check 跨会话读到同一任务；关开关后 create 返回 TASK_DISABLED，开回后 list 正常；设置页四个新控件实测出现。

测试 host 107 + workspace-tasks 11 + pause/wait 29 + archive 3 全过。
