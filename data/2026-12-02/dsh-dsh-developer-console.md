<!-- 20261202-002 -->

## dsh-developer-console 提交署名改写为 Qeggs

2026-12-02 按 R-075 执行首次历史改写：`dsh_plugins/dsh-developer-console`（已公开，github.com/qeggs-dev/dsh-developer-console）的 6 个 `DSH Agent <dsh-agent@local>` 提交改为 `Qeggs <get_boot@outlook.com>`（author 与 committer 都改），第 7 个原本就是 Qeggs。

main 从 b738c56 变成 8476c23，树对象不变（24cf7192），提交信息与作者/提交时间保留。已 `git push --force-with-lease` 推送，远端 main 已是 8476c23。

### 回滚

`.backup\dsh-developer-console-before-rewrite.bundle`（git bundle，含旧 b738c56）。

### 关键限制

DSH workspace-write 沙箱里 **msys sh 起不来**（`couldn't create signal pipe, Win32 error 5`），所以 `git filter-branch`、`git rebase`、`git filter-repo`（要 sh/python 子进程）都不可用；

本次改用纯 git plumbing：`git rev-list --reverse` → 逐提交 `git commit-tree`（带 GIT_AUTHOR_* / GIT_COMMITTER_* 环境变量与原始 epoch 时间）→ `git update-ref` 比较交换。

以后同类改写照此做，或在 danger-full-access 下跑 filter-repo。
