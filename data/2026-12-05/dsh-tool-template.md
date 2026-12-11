<!-- 20261205-008 -->

## 新增 DSH 插件 tool-template：工具调用模板夹层

新增 DSH 插件 tool-template（`@local/tool-template` 0.1.0，工作区 `dsh_plugins/tool-template`，bundle 行 id `tool-template`）。

### 目标

作为工具调用的夹层，把大段内容只存一次，用模板变量填充实参，避免模型重复输出。

## 四个工具

- `tl_call(tool, args, ops?)`：刷新系统变量 → 顺序执行 ops → 渲染 args 中的 `{{name}}` / `{{name.N}}`（`\{{` 转义）→ 落盘 → 经 `ctx.tools.execute` 调用目标工具 → 文本存 `result.0` 并回显。只透传文本；不能调用自身四个工具。
- `tl_set(var, value)`：字符串 / `{file}`（UTF-8，相对会话 cwd，≤4 MiB）/ `{var}`；目标可为 `name`、`name.N`、`name#帧id`；变量缺失自动建帧，存在则改栈顶。
- `tl_create(var)`：压入一帧（复制栈顶值）并返回引用 id。
- `tl_pop(var, count=1)`：弹栈顶 count 帧；`-1` 删整个变量；弹空即删。

## 变量模型

### 每会话一份记录

变量=帧栈，读栈顶；帧 id 永不复用 → `name#id` 稳定。系统变量 `input`（真实用户输入，最新在前，0=底部最新）/ `result`（最近 50 条 tl_call 文本）/ `time`（epoch ms），每次 tl_call 覆盖栈顶，被 pop 后下次重建。

## 持久化

`ctx.storageDomain` 的 `tool_template` 域 / `sessions` 表，per-record，key=sha256(sessionId)，`invalidRecords=backup-and-skip`；

文件在 `〈用户目录〉/.dsh/storages/tool_template/sessions/`。实测重启后变量仍在，不写会话日志。

## 操作与验证

### 七种操作

regex、number、format、slice、concatenate、replace、timeformat（细节见插件 `docs/DETAIL.md`）。单测 90/90；

实机已验证文件加载、模板渲染、四种操作、`result.0` 改写、create→set(ref)→pop、未知变量报错、重启保留、Purpose 行与单层 Error 前缀。未验证插件页的标题/图标渲染；

### 限制

占位符只渲染文本。
