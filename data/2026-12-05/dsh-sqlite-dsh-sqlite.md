<!-- 20261205-001 -->

## dsh-sqlite 改为公开包 @qeggs-dev/dsh-sqlite

dsh-sqlite 发布准备：包名从 @local/dsh-sqlite 改为 @qeggs-dev/dsh-sqlite；

补 MIT LICENSE（Copyright (c) 2026 Qeggs）与 package.json 的 license / author / repository / bugs / homepage / keywords，去掉 private；

README 安装说明改成 install_bundle github:qeggs-dev/dsh-sqlite 并删除本机绝对路径。profile 已 remove_bundle 旧包 + install_bundle 新目录（link 到 dsh_plugins\dsh-sqlite），工具与 schema 正常。

测试 52 项全绿，提交 2e6bd99。

### 遗留

profile node_modules 下 @local/dsh-sqlite 悬挂 symlink（已不在 package.json，不影响加载）；git 历史基线提交仍含旧本机路径，未重写。
