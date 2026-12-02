<!-- 20261202-004 -->

## 署名统一改写完成：28 仓库 234 提交

2026-12-02 按 R-075 完成全量署名统一：31 个本地仓库共 246 个提交从 `@local` 占位身份（含 `qeggs@local`）改为 `Qeggs <get_boot@outlook.com>`（author 与 committer 都改），逐仓库核对树对象不变，提交信息与时间保留。

### 明细

developer-console 6、ui-port-mirror 33、主批 26 个仓库 195、补漏 3 个（dsh-tools-runas 3、session-access-token 8、ui-restart 1）共 12。

有远端的两个仓库已强制推送覆盖：`dsh-developer-console` main b738c56 → 8476c23，`dsh-ui-mirror` main 8d2c8b8 → f7ff631；其余重写仓库无远端。改写前备份全部在 `.backup\<repo>-before-rewrite.bundle`。

### 实现方式

沙箱内 msys sh 起不来（`couldn't create signal pipe, Win32 error 5`），filter-branch / rebase / filter-repo 不可用，改用纯 git plumbing：`rev-list --reverse` → 逐提交 `commit-tree`（带原始 epoch 时间与 GIT_AUTHOR_* / GIT_COMMITTER_*）→ `update-ref` CAS；

映射条件是 author/committer 邮箱以 `@local` 结尾。旧对象与 reflog 未清理（备份保留），需要彻底瘦身时再 `git gc --prune=now`。

### 未动

`qeggs-dev@users.noreply.github.com` 的提交（rawcall、evo-world、aurora-chat-app/web、QQBot 的 GitHub 合并提交）与上游克隆；严格按 R-075 它们也不符合「固定署名」，是否改写待用户定。
