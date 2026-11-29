# lib/ 层文件树状说明

> 运行时代码层。纯手写 ESM JavaScript（Node 20+ 与现代浏览器同构约束见 protocol.js），
> 无构建步骤：`package.json` 的 `exports` 直接指向这些文件。
> 每个文件头部都有同等信息量的模块注释；本文件是导航地图与"谁调用谁"的关系图。

```
lib/
├── index.js          ← Host 加载入口（loader 读 exports["."]）
├── client.js         ← Client 加载入口（/plugins/<id>/client.js，ModuleLoader 包装）
│
│   ── 编排与传输 ──────────────────────────────────────────────
├── service.js        编排核心（被 index.js 创建；依赖下面几乎所有模块）
├── routes.js         HTTP 路由工厂（被 index.js 注册进 ctx.webServer）
├── config.js         配置 schema（被 index.js 用于 loader 校验 + 设置面板）
│
│   ── 智能体能力 ──────────────────────────────────────────────
├── agent-loop.js     只读工具循环（service 的 runJob 调用）
├── tools.js          六个只读工具的定义与执行器（agent-loop 绑定）
├── session-ingest.js 差分摄取器（service 持有实例；tools 的 history_page 复用其翻页）
├── summarizer.js     LLM 摘要助手（service.compressToFit 调用）
│
│   ── 上下文压缩基建 ──────────────────────────────────────────
├── budget.js         token 估算 + 窗口裁剪 + 预算规划
├── timeline.js       时间线渲染（ingest 产物 → 模型文本）
├── spill.js          落盘存储（timeline 的 spillHook 目标；spill_expand 工具的后端）
│
│   ── 安全与共享 ──────────────────────────────────────────────
├── guard.js          路径守卫（tools 全部路径入口）
├── protocol.js       同构常量（index/client/routes/service/tools/timeline 共享）
└── invariant.js      断言 + mountOnce（index.js 幂等护栏）
```

## 依赖方向（箭头指向被依赖者）

```
index ─▶ service ─▶ session-ingest ─▶ protocol
  │        │        ├─▶ (apiProxy.sessions.history 注入)
  │        │        └─▶ clipText(protocol)
  │        ├─▶ budget ◀── timeline(渲染消费) ◀── summarizer(renderBatch 由 service 提供)
  │        ├─▶ summarizer ─▶ @deepseek-ai/dsh-llm(BlockAssembler/createUserMessage)
  │        ├─▶ tools ─▶ guard ─▶ node:path/fs
  │        │       └─▶ protocol(clipText) / spill(expand)
  │        ├─▶ agent-loop ─▶ @deepseek-ai/dsh-llm(createAssistantMessage/createToolResultMessage…)
  │        ├─▶ spill / timeline / guard / protocol
  │        └─▶ (注入: apiProxy, llm, agentDefaultModel)
  ├─▶ routes ─▶ protocol(WITNESS_API)
  ├─▶ config ─▶ schemastery + @deepseek-ai/dsh-settings
  └─▶ invariant(mountOnce)

client.js（自包含单文件）：ModuleLoader 包装 → React/react-dom(require)
  └─ fetch(EventSource) ⇄ routes   —— 唯一跨边界通道是 HTTP/SSE JSON
```

## 逐文件职责速览

| 文件 | 一句话职责 | 关键导出 |
| --- | --- | --- |
| `index.js` | 组装：服务生命周期、路由注册、设置联动、GUIDANCE 声明 | `apply` `inject` `Config` `WITNESS_GUIDANCE` |
| `client.js` | 浏览器半全家：样式注入、API 客户端、控制器、侧边栏条目、React 面板 | `inject` `apply`（经 ModuleLoader） |
| `service.js` | 每会话状态机 + 提问管线 + 命令系统 + SSE 广播 + 原子持久化 | `WitnessHostService` |
| `routes.js` | 四条路由 + 回环/同源围栏接线 + SSE 心跳 | `makeWitnessRoutes(deps)` |
| `config.js` | schemastery schema、默认值、设置命名空间 | `Config` `DEFAULTS` `WITNESS_SETTINGS_NAMESPACE` |
| `agent-loop.js` | 流式步进装配、tool-calls 分派回填、maxSteps 收尾、错误转义 | `runWitnessTurn(args)` |
| `tools.js` | 只读工具 schema+executor：list_dir/read_file/search_text/project_tree/session_history_page/spill_expand | `buildWitnessTools(deps)` |
| `session-ingest.js` | history 尾页→投影→cursor 过滤→缺口向前回填（≤24 页） | `SessionIngestor` `projectHistoryEntry` |
| `summarizer.js` | 结构化骨架摘要合并 + 摘要超限再压缩（≤2 轮防抖） | `mergeDigest(args)` `completeOnce` |
| `budget.js` | CJK 感知估算（ASCII÷4、CJK×1.2）；从新到旧取窗口；预算分层 | `estimateTokens` `takeNewestWithinBudget` `planBudgets` |
| `timeline.js` | `[#seq·HH:MM] 角色: 文本` 渲染；超阈值叶子 spillHook 占位 | `renderTimeline` `spillPlaceholder` |
| `spill.js` | 内容→`~/.dsh/witness/spill/<key>/<n>-<hash8>.txt`，索引随状态持久化 | `SpillStore` |
| `guard.js` | resolveInside（前缀判定）+ verifyRealpathInside（符号链接复核，fs 可注入） | `resolveInside` 等 |
| `protocol.js` | 路由表、SSE 帧词表、JOB_STATUS、命令解析、clipText/errorText | 多个常量与纯函数 |
| `invariant.js` | invariant/assert* + mountOnce（全局符号位 + Fiber 卸载释放） | `mountOnce` 等 |

## Host 生命周期（index.js apply）

1. `mountOnce` 抢全局符号位（重复 loader 注入只生效一次；Fiber 卸载时释放，支持 stop→run 重挂载）。
2. 构造 `WitnessHostService`，`getConfig` 指向"组合行 config 或设置面板实时值"。
3. `ctx.effect` 内注册四条路由；任一失败回滚全部并上抛。
4. `installSettingsSection` 挂接设置命名空间；`sync()` 按 enabled/announceToAgent 增删系统提示声明段。

## Client 生命周期（client.js apply）

1. 注入样式 `<style>`；构造 Api + Controller。
2. 订阅 `ctx.sessions.list` 快照（+1.5s 兜底轮询）：current 会话变化 → `controller.setTarget()` → 重拉该会话 witness 状态。
3. MutationObserver 重试挂载侧边栏条目与会板 overlay（中央窗格可能晚于插件就绪）。
4. 面板首次打开才建 EventSource；所有任务帧按 sessionId 过滤。
5. `ctx.effect` 卸载：清定时器/订阅/DOM/SSE，摘除 html 激活属性。
