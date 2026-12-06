<!-- 20261206-018 -->

## 九连环网页项目：右起第1环、方向键与 Canvas 动画

用户新建的静态网页项目 nine-rings（D:\Projects\Deepseek_Harness_Workspace\nine-rings），已本地 git 提交 fdc5002。

### 状态码约定

字符串左起是第 n 环、最右是第 1 环；舞台剑柄在左，环从柄向右侧剑尖排列。核心 src/core/solver.js 用格雷码路径：solve(code) 返回从当前状态到全 D 的最短合法环号列表（1 基），restore(code) 返回从当前状态到全 U（全挂起）的最短列表；

复原是从当前状态重新规划，不是历史倒放。MAX_RINGS=200，MAX_STEPS=1,000,000，超限返回 too-many-steps。UI 的「求解 →」调 solve、「← 复原」调 restore，方向键 ←/→ 各向全 U/全 D 单步（不回溯时间轴）；时间轴/Home/End 仍可查看当前路径。

D 环在舞台下方逐级降低。默认速度按总步数自适应到约 10 秒（九环全上 341 步落到 4×）。入口 index.html，单文件 nine-rings.html 由 npm run build 生成；npm start 零依赖服务器（默认 4318，占用顺延）；npm test 80 个 node:test 用例。

核心契约 docs/CORE_API.md。

### 关键坑

类选择器 display 会覆盖 [hidden]，已加全局 [hidden]{display:none!important}。
