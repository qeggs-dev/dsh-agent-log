<!-- 20261201-006 -->

## 图片三插件合并为 dsh-image-utils（旧三个已禁用）

dsh-image-utils（@local/dsh-image-utils 1.0.0）把三个图片插件合并成一个：dsh-screenshot（capture_screen）、dsh-image-region（read_image_region）、image-delta（read_image_delta）→ 目录 `dsh_plugins\dsh-image-utils`（独立 git 仓库，初始提交 f407400），bundle `@local/dsh-image-utils`、行 id `image-utils`、配置 `defaultDirectory: screenshots`（键沿用旧插件的）。

### 结构

`index.js` 只做组合；`lib/capture`、`lib/region`、`lib/delta` 各管一件工具；

`lib/decoder.js`、`lib/policy.js`、`lib/paths.js`、`lib/names.js`、`lib/purpose.js` 是共用件（旧插件里 sharp 解析、safeStem、description 校验各写了两遍）。

### 行为保持

三个工具的名称、参数、输出 schema、错误文案全部照搬；截屏的审批契约、窗口模式脱离沙箱、region 的 attachments 注册条件与图片能力门、delta 的同尺寸要求都没变；差别只在注册作用域（每个工具在自己的 inject 域内注册）。

### 测试

100 项单元测试（`node --test-isolation=none --test "tests/*.test.mjs"`）全绿。

### 安装顺序的坑

旧 bundle 仍启用时直接装新插件会报同名工具已注册；「装好但未激活」的 bundle 再 install_bundle 只报 already-installed，必须 remove_bundle 再 install_bundle 才重新激活。

### 当前状态

三个旧 bundle 已禁用（目录与仓库保留）；新插件已激活并实跑通过三个工具。顺带发现 session-utils 激活报 `ReferenceError: waitTimeoutMs is not defined`（待查）。
