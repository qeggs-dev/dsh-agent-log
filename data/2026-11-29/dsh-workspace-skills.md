<!-- 20261129-004 -->

## 新增 DSH 插件 workspace-skills（工作区技能，2026-11-29）

目录 `〈工作区〉/dsh_plugins/workspace-skills`，包 `@local/workspace-skills` 0.1.0，独立 git 仓库，初始提交 4812cd4，已 install_bundle 进 desktop profile（application: applied），重启后三个工具实测可用。

### 作用

把会话工作区的 `./skills` 作为独立 skill 树，自带 list/search/read。

### 关键约束

DSH 内置 skill 名硬性 kebab-case（`^[a-z0-9]+(-[a-z0-9]+)*$`，`ctx.skills` 校验与官方 `skill` 工具都会拒绝 `a.b`），所以按用户要求「完全使用自己的 skill 系统」**不注册 ctx.skills、不注入会话目录**。

三个工具都带必填 `description`（R-005，结果首行 `Purpose:`）：`workspace_skill_list`（列出树，`name` 聚焦子树、`depth` 1–8 默认 2，组标 `[group]`、平铺文件标 `[file]`，跳过项带原因）；

`workspace_skill_search`（JS 正则，`target` name/content/both 默认 both，`ignoreCase` 默认 true，返回技能名 + 正文行号片段，超过 limit 标 truncated）；

`workspace_skill_read`（点号逐段解析，目标是目录就载入该目录 `SKILL.md`；无 `SKILL.md` 的目录是 group，返回 kind=group 与直接子项而非报错；返回剥离 frontmatter 的正文、`dir` 资源基目录、`path` 实际文件）。

### 目录约定

`<root>/<a>/SKILL.md`=a、`<root>/<a>.md`=a、嵌套目录=点号（`a/b/SKILL.md`=a.b）、`a` 目录与 `a.md` 同名时目录优先并把平铺文件记为 skipped、空目录与符号链接跳过。

### 命名

每段 `^[A-Za-z_][A-Za-z0-9_]*$`（字母或下划线开头，之后字母/数字/下划线），段 ≤64、全名 ≤200；大小写保留，读取精确名优先、唯一大小写不敏感匹配也接受、多候选报 AMBIGUOUS_NAME。

frontmatter 极简解析（description / whenToUse、`|` 与 `>` 块、引号、BOM/CRLF），无 frontmatter 时描述取正文第一行。

### 配置

`root`=skills（必须是工作区内相对路径，拒绝绝对路径与 `..`）、`maxDepth` 8、`maxSkills` 500、`maxFileBytes` 256 KiB、`maxMatches` 50、`maxPatternLength` 500、`maxCallMs` 15 s；

非法值回落默认并在结果带 `configWarnings`。测试 42 项全绿（`node --test-isolation=none --test "tests/*.test.mjs"`，沙箱内必须关隔离开）。

### 实测

list 默认深度 2、focus+depth 3、search name/content、read 目录/平铺/group、NOT_FOUND/INVALID_ARGS/INVALID_PATTERN 全部符合；验证用的临时 `skills/` 示例树已入回收站。

**路径边界（2026-11-29 加固，提交 ca0502c）**：名字段正则不含分隔符 / 点段，解析只查发现树，不用名字拼路径；

扫描根用 **native realpath**（JS 版 realpath 看不穿 Windows junction）核对必须仍在会话工作区内，否则整次调用报 `ROOT_ESCAPED`；

嵌套条目按 `readdir` 的 Dirent 跳过符号链接与 junction（Dirent 把 junction 报成 symlink；`lstat` 反而报成目录），`SKILL.md` 也按 Dirent 判断，链接不能冒充 bundle；

读取正文前再 `lstat` 一次，非普通文件报 `NOT_REGULAR`。

### 实测

`skills/evil` junction 指向工作区外时被 skipped、read/search 都看不到内容；`.tmp-traversal/skills` 指向外部时整次调用报 `ROOT_ESCAPED` 并拒扫。测试 56 项（55 通过 + 1 项因本机无文件符号链接权限跳过）。

### 残余

同卷硬链接（需目标目录写权限）与发现后被本地并发替换的 TOCTOU 只做 `lstat` 兜底，不另做防御。
