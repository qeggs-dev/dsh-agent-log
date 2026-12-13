# 个人 DSH 使用记录

每天从记忆库里取「昨天」可公开的记录，生成一页个人日志。页面是静态站点：
外壳固定，数据每天由生成器重建。

```
index.json                 根索引：所有天、最新一天
data/<date>.json           当天日志：标题、项目、正文、标签
index.html                 外壳
assets/app.js              读索引 → 读当天 JSON → 渲染
assets/style.css           样式（浅色 / 深色）
assets/favicon.svg         图标
scripts/build_log.mjs      生成器：PostgreSQL 记忆库 → 上述数据
scripts/build-preview.py   把整站打成单文件 preview.html
README.md                  本文件
SKILL.md                   操作手册（给 agent 看的：怎么加一天、怎么排错）
```

## 数据从哪里来

记忆库已迁移到本机 Docker 上的 PostgreSQL：

- 容器 `dsh-memory-pg`，库 / 用户 `dsh_memory`，只监听 `127.0.0.1:5434`。
- 密码从 DSH 凭据 `DSH_MEMORY_PG_PASSWORD` 读取，不写进仓库。
- **只发布 `entry_public` 白名单里的 active 条目**；撤回就是删掉那一行。
- 生成器在写出标题与正文前做脱敏：盘符路径、用户目录、内网地址、用户名、主机名会换成
  `〈工作区〉` / `〈用户目录〉` / `〈内网地址〉` 等占位符。

## 每日流程

```bash
# 默认取昨天（Asia/Shanghai）
node scripts/build_log.mjs

# 指定日期 / 重建全部
node scripts/build_log.mjs --date 2026-12-12
node scripts/build_log.mjs --all

# 校验 data/ 与 index.json 是否和记忆库一致
node scripts/build_log.mjs --check

# 本地预览（沙箱里不能监听端口，用单文件）
python scripts/build-preview.py
```

发布：`git add index.json data` → `git commit -m "log: <date>"` → `git push`。
GitHub Pages 会在推送后重建；根目录的 `.nojekyll` 不要删。

## 界面

- 标题右侧是月历：只有存在公开记录的日期可选（蓝色），不可选日期为灰色；选中日期缩小并带外圈。
- 点击卡片进入单条详情页；详情页可返回当天。
- 点击卡片或详情页里的标签会把标签加入筛选器；筛选器在当天页顶部，可逐个移除或清除。

## 契约

`index.json`：

```json
{
  "schemaVersion": 1,
  "generator": "build_log.mjs 1.0.0",
  "updated": "2026-12-13T17:00:00+08:00",
  "latest": { "date": "2026-12-12", "entries": 3 },
  "days": [
    { "date": "2026-12-12", "weekday": "周五", "entries": 3, "projects": 3,
      "file": "data/2026-12-12.json" }
  ]
}
```

`data/<date>.json`：

```json
{
  "schemaVersion": 1,
  "generator": "build_log.mjs 1.0.0",
  "date": "2026-12-12",
  "weekday": "周五",
  "entries": [
    { "id": "20261212-001", "title": "…", "project": "…", "section": "SEC:02",
      "body": "…", "tags": ["…"] }
  ]
}
```

正文支持的最小语法：空行分段、`### 小标题`、`- 列表`、`**粗体**`、`` `代码` ``、
`[文字](https://…)`。页面先转义再渲染，不接受 HTML。

## 部署

1. 仓库 Settings → Pages → Source 选分支根目录
2. 保留根目录的 `.nojekyll`
3. 免费账号只有公开仓库能开 Pages；私有仓库需要 GitHub Pro

## 说明

这个仓库的前身是「工作区日志」：结构、视觉与数据源都围绕公开记忆条目重新做过。
旧的三栏日志、Markdown 正文文件、概览 SVG 与搜索索引已移除，只保留每日 JSON 与单页时间线。
