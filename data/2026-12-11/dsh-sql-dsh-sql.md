<!-- 20261211-001 -->

## dsh-sql 支持 MySQL 8 caching_sha2（TLS / 公钥）

按用户 2026-12-11 要求补 MySQL 8 默认的 caching_sha2_password。

### 原因

mysql2 在无 TLS 时要求服务器 RSA 公钥，之前测试只能把账号改成 mysql_native_password。

### 实现

lib/config.js 新增 mysqlAllowPublicKeyRetrieval（默认 false）、mysqlSsl（默认 false）、mysqlSslRejectUnauthorized（默认 true）；

lib/drivers/mysql.js 新增 mysqlConnectionOptions()，把这些映射到 mysql2 的 allowPublicKeyRetrieval 与 ssl.rejectUnauthorized；

connect() 捕获 caching_sha2 的 RSA 报错并追加中文可用提示（改用 mysqlAllowPublicKeyRetrieval: true，或 mysqlSsl: true，自签证书再加 mysqlSslRejectUnauthorized: false）。

cordis.patch.yml 与 README 同步。

### 验证

单测 37 项全绿（新增选项映射与错误提示两项）。真实容器 MySQL 8.0.46 实测：默认配置拒绝 caching_sha2 且带 Hint；mysqlAllowPublicKeyRetrieval: true 连接成功（current_user=sha@%）；

### mysqlSsl

true + rejectUnauthorized: false 连接成功；

### mysqlSsl

true 默认校验时被自签证书拒绝（预期）。重启 DSH 后 Host 内 open sha 账号复现默认拒绝与 Hint，native 账号 open/query/close 正常，close 状态已显示 closed。

### 限制

caching_sha2 的成功路径目前只在驱动层验证；Host 工具要用需在配置里显式打开上述选项。提交 4b23ea0。

<!-- 20261211-002 -->

## dsh-sql PostgreSQL 真库验收；sql_schema 补齐主键与索引列

接 2026-12-11 MySQL 验收，用 Docker 镜像 postgres:16-alpine（docker.m.daocloud.io）在 5433 起 dsh_test，密码走 〈用户目录〉/.dsh/.credentials.yaml 的 SQL_TEST_PG_PASSWORD。

Host 工具实测：sql_lifespan_control 打开 postgresql://127.0.0.1:5433 + postgres + dsh_test 成功；sql_exec 建表并插入（changes=1）成功；sql_query 返回 pg-live；

sql_lifespan_control close 显示 closed。

### 发现并修正

原 PostgreSQL schema 把所有列标成 primaryKey=false，索引 unique 恒 false 且 columns 为空。

改为先查 information_schema 主键列集合，再用 pg_index + unnest(indkey) + json_agg 取索引的 unique/origin/partial/columns；json_agg 避免 name[] 被 pg 解析成字符串 {id}。

驱动层脚本验证 notes_pkey unique=true origin=primary columns=[id]，notes_body_uq unique=true columns=[body]；重启 DSH 后 Host 内 sql_schema 输出一致。单测 37 项全绿；提交 6633401。

Docker 经验：从 DSH 会话里 Start-Process 启动的 Docker Desktop 属于 DSH 的 job object，DSH 重启会一并终止；手动从开始菜单启动的实例不受影响。测试容器 dsh-mysql 与 dsh-pg 仍在本机运行。

<!-- 20261211-003 -->

## dsh-sql 新增 sql_trigger（list/create/drop/enable/disable）

按用户 2026-12-11 要求新增 sql_trigger，补齐 sql_schema 只能看到触发器名字的缺口。

### 操作

list（按表可选，返回 name/table/timing/events/body）、create（name/table/timing/events 必填；SQLite/MySQL 用 body，PostgreSQL 用已有 function）、drop、enable/disable（仅 PostgreSQL）。

DDL 只接受简单标识符或 schema.name，由 lib/triggers.js 拼接并 quoteIdent，不接受整段裸 SQL；SQLite body 自动包 BEGIN...END；MySQL 不支持 INSTEAD OF 与 WHEN；PostgreSQL 触发器执行函数。

### 驱动元数据

SQLite 从 sqlite_master.sql 解析 timing/events；MySQL 查 information_schema.TRIGGERS（按 action_order 聚合事件）；

PostgreSQL 查 pg_trigger.pg_get_triggerdef，并用 tgtype 位掩码解码 timing/events；enable/disable 走 ALTER TABLE ... ENABLE/DISABLE TRIGGER。

### 测试

新增 tests/triggers.test.mjs（DDL 三方言、非法定义、tgtype 解码、SQLite create/list/drop 端到端），全套 41 项全绿。

### 真实容器

MySQL 8.0.46 与 PostgreSQL 16.16 均验证 create→fire→list→drop；PostgreSQL 另验证 disable 后不触发、enable 后恢复。

MySQL 验证中发现 binlog 开启时非 SUPER 账号建触发器需要 log_bin_trust_function_creators=1（已在 README 说明）。

Host 验收：重启后 sql_trigger 注册成功，SQLite 临时库 create/list/drop 全通过；drop 不带 table 时输出曾含 undefined 被 JSON 校验拒绝，已改为省略字段，并顺带修正 create 的动词文案。提交 04457ac、1c8506a、f75d691。

<!-- 20261211-004 -->

## dsh-sql 新增 sql_activity / sql_transaction / sql_table / sql_routine 与四项增强

按用户 2026-12-11 决定，把此前建议的工具全部实现，并交由 5 个子代理并行开发，lead 集成。

### 提交

47bc412（模块化 tool-kit）、4cc2807（四个工具 + 增强）、52c006f（PG 会话过滤修正）。

### 新工具

sql_activity（list/kill；MySQL processlist/KILL，PG pg_stat_activity + pg_cancel_backend/pg_terminate_backend，SQLite 提示无会话）；

sql_transaction（begin/commit/rollback/savepoint/rollback_to/release，WeakMap 按连接保存状态，跨工具调用保持）；

sql_table（结构化 create/drop/create_index/drop_index/create_view/drop_view，逻辑类型映射三方言，SQLite autoIncrement 限单列 INTEGER 主键，MySQL TEXT 索引自动 255 前缀）；

sql_routine（PG 函数 list/create/drop，drop 支持 kind=function/procedure/routine）。

### 增强

sql_script import 支持 CSV（RFC4180、表头、空值 NULL）；sql_query explain（SQLite EXPLAIN QUERY PLAN、MySQL EXPLAIN、PG EXPLAIN FORMAT JSON，只读检查针对内层语句）；

MySQL/PG schema 支持 * → % 与 %/_ LIKE；MySQL schema-only dump（SHOW CREATE TABLE，拒绝 data/all，PG 仍不支持）。

### 集成时修复的问题

① lib/ops.js 原来在任何打开的 SQLite 事务后都 ROLLBACK，导致 sql_exec 会终结 sql_transaction；现在先判断外部事务，存在则加入且不回滚，并在脚本自带 COMMIT/ROLLBACK 时清理跟踪状态；

② MySQL 文本列建索引报 key length，sql_table 查 information_schema 自动补 (255) 前缀，DDL builder 增加 prefixes 参数；

③ sql_activity 的 PG 查询把 checkpointer 等后台进程也列出来，改为 backend_type='client backend'；④ sql_routine 只能 DROP FUNCTION，增加 kind 参数支持 procedure/routine。

### 测试

93 项全绿（新增 activity 8、transaction 13、table 11、routine 7、enhancements 13）。

### 真实容器验收

MySQL 8.0.46 与 PostgreSQL 16.16 上验证 sql_table 建表/索引/视图、schema pattern、explain、MySQL dump、sql_activity list、sql_transaction begin+insert+rollback、sql_routine create/list/drop；

Host 内 SQLite 验证 sql_table、事务与 sql_exec 共存、CSV 导入、explain、activity 说明行，MySQL 验证 TEXT 索引自动前缀。

### 遗留

MySQL/PG 的 activity kill 未真杀会话（避免影响容器）；CSV 导入只在 SQLite 真跑；PG dump 仍未实现；sql_table 的 MySQL 前缀固定 255，长索引键需求未开放参数。

<!-- 20261211-005 -->

## dsh-sql 补充验收：activity kill、MySQL/PG CSV 导入、PostgreSQL schema dump

接 20261211-004 的遗留，把剩余项补测/补齐。提交 4e1f3a5（PG dump + activity 时间戳）、88e8a7c（文档），测试增至 95 项全绿。

1) sql_activity kill 真实验证：后台 Node 进程各开一个连接跑 sleep(300)/pg_sleep(300)。

MySQL list 看到 id=16、state=User sleep、info=select sleep(300)，kill 后脚本收到 PROTOCOL_CONNECTION_LOST；

PostgreSQL list 看到 pid=213，kill（pg_cancel_backend）后脚本收到 canceling statement due to user request，同 pid 再 kill terminate=true 后被 FATAL 57P01 断开。

2) CSV 导入 MySQL/PostgreSQL：同一份 CSV（表头 name,qty；含带逗号的 quote 字段与空 qty）分别导入 csv_items / csv_items_p，均 rows=3，查询得到 beta,2 与 qty=NULL，说明引号解析、空值 NULL、类型转换都正常。

3) PostgreSQL schema-only dump 实现并验证：新增 tableDdlForPostgres（columns/identity/default/not-null/PK）与 dumpPostgresSchema（information_schema 表列表 + pg_attribute.format_type + pg_index 主键），驱动 capabilities.dump=true，dump(data/all) 明确拒绝。

真实 PG 导出 6 张表，CREATE TABLE 含 identity/默认值/主键；

### 已知限制

serial 的 nextval 默认值会保留但序列本身不导出，其他索引/外键/触发器不包含（文件头已注明）。

4) 修 sql_activity 的 PG 输出：pg 返回 query_start 为 Date，Host JSON 校验报 value is not lossless JSON；

现在把 Date 统一转 ISO 字符串，真实 active 会话列表验证通过（query_start 为 2026-12-11T01:15:17.243Z）。

### 剩余未做

MySQL 索引前缀长度仍固定 255（未开放参数）；PG dump 不含序列/外键/非主键索引。

<!-- 20261211-006 -->

## dsh-sql：自由模式（raw SQL / 多语句）与设置页（常规 + 白名单）

用户要求“像 SQL Client 一样自由”并要设置页管理白名单、改掉代码里的常数，随后指定设置页用两个标签：常规（常量）与白名单。

自由模式（提交 c13cef6、8577a3）：① sql_query 不再是只读单语句，支持多语句、DDL、DML、PRAGMA，走 execScript，返回最后一个结果集的 columns/rows 加 statements/changes；explain 仍只接受单条并返回计划。

② sql_table / sql_trigger / sql_routine 新增 op=raw + sql，直接执行整段 SQL（也走 execScript，支持多语句）；非 raw 的结构化行为不变。③ 删除 sql_query 里的 isWriteStatement/isPragmaWrite 引用；

SQLite authorizer 与实例审批约束保留。

设置页（提交 e70bb32）：新增 client.js（settings.section id sql-access、settings.section.icon 数据库+盾牌 SVG）、lib/settings-store.js、lib/access-routes.js。

### 设置面板两个标签

常规默认，编辑十个运行参数（maxRows/maxBytes/maxTables/maxFileRows/busyTimeoutMs/connectTimeoutMs/allowOutsideWorkspace/mysqlAllowPublicKeyRetrieval/mysqlSsl/mysqlSslRejectUnauthorized），保存参数/刷新；

白名单标签列出 driver/target/addedAt/note/短 hash 并可逐条移除、刷新。

数据存在 $DSH_HOME/plugin-data/dsh-sql/settings.json（无 DSH_HOME 时 〈用户目录〉/.dsh/dsh-sql/settings.json），保存时 normalizeConfig 叠加到 bundle 配置并 Object.assign 到运行中的 config 对象，现有实例即时生效；

连接级参数只对之后新开的连接生效。Host API：GET/POST /dsh-sql/api/settings、GET /dsh-sql/api/access、POST /dsh-sql/api/access/forget，均过 connection.requestRejection 与写请求 Origin 检查。

### 验证

121 项测试全绿（新增 access-routes 22、client-render 1）。

### 页面实测

设置面板出现 SQL 白名单入口与自定义图标，常规标签显示全部十个参数并可保存（POST maxRows 150 后 GET 读回 150，再恢复 200），白名单标签显示已有条目，点移除后 /access count 变 0。

### 截图

screenshots/sql-settings-page.png、screenshots/sql-settings-whitelist.png。

### 常量展示与限制

连接级参数（busyTimeout/connectTimeout/mysqlSsl*）只影响新连接；设置文件与 access.json 同目录；旧 access 条目（.tmp/sql-live2.db）在验收移除测试中已删除。

<!-- 20261211-008 -->

## dsh-sql 设置页 UI 修正：溢出、改用开关、对齐官方样式

### 用户反馈三点

① 设置页内容超出容器边缘；② 布尔项不应优先用勾选框，应用开关；③ 风格要与官方设置页一致，尽量复用官方样式。

处理（提交 7fd9919，仅改 client.js）：1) 溢出：白名单原六列表格固定列宽总和超过面板宽度，改为纵向条目行（驱动徽标 + 目标省略号 + 移除按钮一行，添加时间/备注/hash 一行），所有容器 min-width:0；

实测内容宽 564px，scrollWidth == clientWidth，无元素越过右边界。2) 开关：新增 Toggle 组件，button[role=switch][aria-checked] + thumb，替换四个布尔项的 input[type=checkbox]。

3) 官方样式：读取运行中官方设置页 CSS 规则，复制其值到本地类名（.dsh-sql-row/title/desc/switch/thumb/input）：行 border-bottom .5px var(--dsw-alias-border-l2)、padding 16px 0、gap 24；标题 14/20；

描述 12/18 secondary；开关 36x20、padding 2、圆角 999、品牌色 var(--dsw-alias-brand-primary)、thumb 16、checked translate(16px)；输入框 140px、圆角 8。常规改为标题+描述左、控件右的官方行布局，去卡片边框；

白名单改为官方行分隔样式；删除旧 grid/checkbox/table 死样式；document.head 注入一次（无 DOM 自动跳过）。

### 验证

121 项测试全绿；浏览器实测常规 4 switch、0 checkbox、6 数字输入且无横向溢出；白名单临时 sqlite 记录验证后已移除并删库。

### 截图

screenshots/sql-settings-general-v2.png、sql-settings-whitelist-v2.png/v3.png。

<!-- 20261211-010 -->

## dsh-sql 远程仓库迁移：dsh-sqlite → dsh-sql 并推送 main

本地仓库 〈工作区〉/dsh_plugins/dsh-sql 原先没有任何 git remote；GitHub 上存在 qeggs-dev/dsh-sqlite（空仓库，默认分支 main，无提交，描述仍是 SQLite tool）。

### 处理

用已登录的 gh（qeggs-dev，repo scope）执行 gh repo rename dsh-sql --repo qeggs-dev/dsh-sqlite，旧地址会自动重定向；

更新描述为 Generic SQL client for DeepSeek Harness: SQLite / MySQL / PostgreSQL, with whitelist approvals and a settings page，并加 topics deepseek-harness/dsh/sqlite/mysql/postgresql/plugin；

本地 git remote add origin git@github.com:qeggs-dev/dsh-sql.git，push -u origin main 成功。

### 现状

https://github.com/qeggs-dev/dsh-sql，远程 main 头 = 7fd9919（设置页布局/开关样式修正），仓库约 1.77 MiB（vendor 已提交）。

package.json 的 repository/bugs/homepage 与 README 的安装命令本来就指向 qeggs-dev/dsh-sql，无需再改。
