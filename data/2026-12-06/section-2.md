<!-- 20261206-013 -->

## 工作区二次整理待办

首次整理后剩下的三件事：① `dsh-desktop-presets`、`dsh-desktop-shell`、`dsh-plugin-atlas`、`dsh-stall-monitor`、`repeater_plugins` 仍在 `dsh_plugins/` 之外，与 R-014 不一致；

迁移前先查 profile 是否 `link:` 到这些路径，且必须 `remove_bundle` + `install_bundle` 新路径再重启，不能直接移动。

② `.tmp/` 里 2026-09～11 的一次性探针可整批入回收站，但其中的 `MEMORY.*.db`（body / title / before-* 备份）必须保留。③ `screenshots/` 只增不减，可定期按日期归档，默认输出目录本身不动。
