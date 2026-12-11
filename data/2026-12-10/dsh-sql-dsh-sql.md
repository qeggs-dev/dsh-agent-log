<!-- 20261210-008 -->

## dsh-sql：SQLite / MySQL / PostgreSQL 通用 SQL 客户端

按用户 2026-12-10 要求，把 dsh-sqlite 更名为 dsh-sql 并转型为通用 SQL 客户端：打开工具新增驱动类型（SQLite / MySQL / PostgreSQL），SQLite 填文件路径，MySQL 填 BaseURL + 用户名，PostgreSQL 填 BaseURL + 用户名 + 数据库名；

其余工具一律只接受已打开实例的 id。

### 工具

sql_lifespan_control（open/create/close）、sql_access（remember/list/forget）、sql_status、sql_query、sql_exec、sql_schema、sql_script（apply/dump/export/import）、sql_admin。

全部必填 description。

### 审批与白名单

打开时按「驱动 + 目标 + 用户名 + 库名（或 SQLite 规范化绝对路径）」算 SHA-256 hash；

hash 不在白名单则请求一次 approval（仅 allowed-once 继续），成功后用 sql_access remember 把 hash 落到 〈用户目录〉/.dsh/dsh-sql/access.json（可配置），下一次同连接不再审批。打开失败不注册实例。

### 实例

backendResources.register(kind: sql) 返回 sql-N，缺省 sql-local-N；close 关闭连接并释放资源。所有查询/写入/结构/脚本/维护工具只认 instance，未打开一律报错。

### 驱动

SQLite 沿用 node:sqlite，保留路径沙箱、ATTACH/危险 PRAGMA/读文件函数 authorizer、只读实例连接级拒写；MySQL 用 vendored mysql2（? 占位），PostgreSQL 用 vendored pg（? 自动转 $n）；

密码只从 DSH 凭据或同名环境变量读取，默认键 SQL_<DRIVER>_<HOST>_PASSWORD。

### 能力差异

dump 与 backup 仅 SQLite；vacuum SQLite/PostgreSQL；analyze/optimize 三驱动；integrity_check SQLite 与 MySQL（CHECK TABLE）；

quick_check/foreign_key_check/wal_checkpoint 仅 SQLite。不支持的操作明确报错。

### 工程

目录 dsh_plugins/dsh-sql，包 @qeggs-dev/dsh-sql，cordis 行 id sql，vendor 内 25 个包（mysql2 3.26.5、pg 8.23.1）。测试 35 项（lifecycle/query/drivers）全绿；

真实 GUI 实测：create → exec → query → remember → close → 重开 whitelisted 免审批，通过。

### 限制

MySQL/PostgreSQL 尚未用真实服务器做端到端（用户暂无环境，提出可下载一个）；本机没有 mysqld/postgres 命令。提交 3e45aaf、6cbe78a、c4b3d2f。
