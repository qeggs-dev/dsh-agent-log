---
name: dsh-usage-log
description: 维护「个人 DSH 使用记录」站点——每天从 PostgreSQL 记忆库里取昨天已通过 entry_public 白名单的记录，生成 data/<date>.json 与 index.json，并校验/预览/发布。新增一天、排查站点不更新、复核公开边界时使用。
---

# 个人 DSH 使用记录（devlog）

每天从记忆里取「昨天」可公开的记录，生成一页日志。**数据文件一律不要手改**：它们是
`scripts/build_log.mjs` 的产物，手改会被下次生成覆盖，也绕过白名单与脱敏。

## 结构

```
index.json                 根索引：days[] + latest
data/<date>.json           当天条目：id / title / project / section / body / tags
index.html                 外壳
assets/{app.js,style.css,favicon.svg}
scripts/build_log.mjs      生成器（PostgreSQL → JSON）
scripts/build-preview.py   单文件 preview.html
README.md                  项目说明
```

## 新增一天（日常）

1. 目标日期 = 昨天（Asia/Shanghai）。确认候选条目已进白名单：

   ```sql
   SELECT e.id, e.section_key, e.title, left(e.body, 200)
     FROM entries e
    WHERE e.status = 'active' AND e.date = '<yesterday>'
      AND e.section_key IN ('SEC:02','SEC:03','SEC:04')
    ORDER BY e.sort_order;
   ```

   敏感内容（内网地址、用户名、主机名、序列号、凭据、个人状况）不要写入 `entry_public`。
   写白名单：

   ```sql
   INSERT INTO entry_public(entry_id, note, approved_by, approved_at)
   VALUES ('<id>', '每日公开粗筛', 'agent', '<+08:00 时间>')
   ON CONFLICT (entry_id) DO NOTHING;
   ```

2. 生成 + 校验：

   ```bash
   node scripts/build_log.mjs --date <yesterday>
   node scripts/build_log.mjs --check
   python scripts/build-preview.py
   ```

3. 发布：

   ```bash
   git add index.json data
   git commit -m "log: <yesterday>"
   git push
   ```

## 硬规则

1. **白名单是唯一出口**：`entry_public` 里没有的条目不会出现在站点上；撤回就是删掉那一行。
2. **不手改 `data/`、`index.json`**：改内容就改记忆条目或白名单，然后重生成。
3. **不写本机内容**：生成器会替换盘符路径、用户目录、内网地址、用户名、主机名，但白名单那关才是主闸门。
4. **提交前扫一遍**（应为空）：

   ```bash
   git grep -nIE '[A-Za-z]:\\|~/\.|Administrator|192\.168\.|10\.[0-9]+\.|172\.(1[6-9]|2[0-9]|3[01])\.' -- data/
   ```

5. 生成器只读 `entry_public` 白名单；不要为了「多显示几条」绕过它。
6. 改格式先想 `schemaVersion`：破坏性变更才 +1，并同步改 `assets/app.js`。
7. 提交信息用 `log: <date>`（日常）或 `feat:` / `fix:`（外壳与脚本）。

## 数据源

- PostgreSQL `dsh_memory`，容器 `dsh-memory-pg`，`127.0.0.1:5434`。
- 密码从 DSH 凭据 `DSH_MEMORY_PG_PASSWORD` 读取；不写进仓库。
- 生成器连接 `entry_public` + `entries` + `entry_tags`，只取 `status='active'`。

## 排查

| 现象 | 先看 |
|---|---|
| 当天没更新 | 生成器是否跑了；`git log -1`；Pages 部署状态；`index.json.updated` 是否变 |
| 页面空白 | 浏览器控制台；`index.json` 是否合法；`data/<date>.json` 的 `file` 路径 |
| 标题被截断 | 生成器按 48 字截断；写条目时把 `title` 控制在 48 字内更自然 |
| `--check` 报 DIFF | 白名单改过但没重生成；跑一次 `node scripts/build_log.mjs --all` |
| 预览打不开 | 用 `scripts/build-preview.py` 生成 `preview.html`，直接双击；不要起端口 |
