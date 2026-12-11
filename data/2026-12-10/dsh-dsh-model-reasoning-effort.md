<!-- 20261210-001 -->

## 新增 dsh-model-reasoning-effort（reasoning_effort 工具）

新增 DSH 插件 **@local/dsh-model-reasoning-effort**（工作区 dsh_plugins/dsh-model-reasoning-effort/，独立 git 仓库，首提交 5e320a4），只注册一个模型工具 **reasoning_effort**。

### 用户要求原话

「可以让模型调用 reasoning_effort 工具不填参数来获取当前的思考强度，并填入值以设置新的思考强度；如果填入值模型不支持（不是模型列表中思考强度的枚举），就拒绝设置」。

### 实现

Host-only，`inject = ['tools']`，通过 `ctx.get('llm')` 取 LLM 注册表、`exec.agent.model` 读写会话选择。

读取走 `agent.model.current()` + `ctx.llm.resolveModelInfo(provider, model)`，返回生效值（显式选择优先，否则模型目录的 `reasoning.defaultEffort`；

模型不支持时为 null / source=none），并列出 `reasoning.efforts` 枚举。设置先校验 `effort` 是否在该枚举内，不在则报错并列出可用值，不调用 `model.select()`；与生效值相同直接 `changed:false`；

否则 `agent.model.select({provider, model, reasoningEffort})` 追加 `model/selection`，从下一个未开始的步骤生效，并用 `model.current()` 复核。只写当前会话，不改 `agentDefaultModel` 的全局默认。

### 参数

`description` 每次调用必填（R-005）；`effort` 可选，省略即读取，传入则按枚举校验。2026-12-10 用户追加修正：并非「无参读取」，而是 `effort` 为空时读取、`description` 始终必填；

空参数 `{}` 报 description 必填，不当作读取（与 change_style 一致，见 R-029）。

### 模块拆分

`lib/efforts.mjs`（纯校验 / 状态折叠 / 渲染）、`lib/route.mjs`（服务与 Agent 解析、目录查询包装）、`index.js`（工具注册）。

### 测试

`node tests/efforts.test.mjs` 6/6 + `node tests/tool.test.mjs` 11/11 全绿（假 ctx / 假 Agent，不连真实模型、不碰 profile）。

读取结果始终返回完整的 `supported` 枚举（每项含 `id` / `name` / `description` / `current`），`current` 标出当前生效值，渲染文本用 `[current]` 标出；不传 `effort` 时同样返回全量枚举。

### 安装

profile package.json 增加 `"@local/dsh-model-reasoning-effort": "link:〈工作区〉/dsh_plugins/dsh-model-reasoning-effort"` 并加入 `dsh.profile.bundles`，profile 里 `pnpm install` 完成；

改 profile 后本次 Host 已重新组合并直接出现该工具（未重启）。

实机验收（本会话）：`reasoning_effort({description})` 返回 provider deepseek-official / model deepseek-flash / currentEffort low / source selected / defaultEffort high / supported off,low,high,max；

`effort:"ultra"` 被拒绝（错误含全部可用值）且未写会话；`effort:"high"` 返回 changed true（previous low）、再读为 high selected；随后 `effort:"low"` 复原为 low。

修正后实测（重启加载新代码）：`{}` 被拒绝并提示 description 必填；`{description:"..."}` 正常读取。

### 文档

README（行为 / 参数 / 返回 / 安装 / 限制）、SKILL.md（安装与验收）、MIT LICENSE（Copyright (c) 2026 Qeggs）、locale en/zh、自绘 icon.svg。
