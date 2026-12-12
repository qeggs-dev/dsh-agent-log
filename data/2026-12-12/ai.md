<!-- 20261212-001 -->

## 虚拟时钟：让普通 JS 页面零改动被逐帧渲染

2026-12-12 用户提出核心诉求（原话：「怎么做才能让 JS 方更自然，而不是让 JS 去适应外部 API」），据此落地**虚拟时钟**方案，取代「作者写好 `__seek(t)`」的约定式写法。

① 机制：渲染器用 `Page.addScriptToEvaluateOnNewDocument` 在页面脚本之前注入 runtime（`tools/lib/vclock.mjs` + `tools/lib/runtime.mjs`，用 `buildRuntimeScript()` 打包成无 import/export 的经典脚本），接管 `requestAnimationFrame` / `setTimeout` / `setInterval` / `performance.now` / `Date.now`，并把 CSS 动画 `pause()` 后 `currentTime = t`。渲染器每帧调用 `window.__beginFrame(t)`：推进虚拟时钟 → 若有 `__seek` 也调用 → 定位 CSS 动画 → 两次真实 rAF 等绘制。
② 页面零改动：`src/natural.html` 只写普通 rAF + setTimeout + CSS 动画，未做任何渲染器适配；实测推进到 0.5s / 2.5s 后 DOM 状态正确（rAF 计数 2→3、setTimeout 在 1.2s 触发、CSS transform 从 matrix(0.92388,…) 变到 matrix(-0.382683,…,555,720)）。唯一约定是 `window.__duration`。
③ 已知边界：倒退不回滚已触发的定时器（2.5s 倒回 1.0s 文案仍是已改写），所以「普通 JS」适合一次性成品、不适合需要任意跳帧调参的段落；`<video>`/音频/WebGL 时间未接管。两条路并存：普通 JS（零成本、只能前进）与受控场景（`__seek`，可任意跳帧）。
④ 测试：`vclock` 11 项、`runtime` 8 项，全仓 61 项通过（label 19 / timeline 8 / keyframes 10 / build 5 / vclock 11 / runtime 8）。文档见 `docs/pipeline.md`「让 JS 自然：虚拟时钟」。
