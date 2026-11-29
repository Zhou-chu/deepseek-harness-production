# @local/dsh-multimodal-routes

让 DSH 正确识别「实际支持图像输入、但上游适配器没登记」的模型。

## 为什么需要它

`dsh-tool-fs` 的 `read_image` 在读取前会问 `llm.resolveModelInfo()`：

```js
if (active.inputModalities === void 0 || !active.inputModalities.includes("image"))
    throw new Error(`model "${model}" does not declare image input; ...`);
```

而多个 provider 适配器的模态判定**不查远端数据**，只查**编译进包的硬编码表**：

| provider | 实现 | 实测 |
| --- | --- | --- |
| `command-code`（`dsh-chatgpt-subscription`） | `commandCodeModelDef(modelId)?.inputModalities ?? ["text"]` | 表内 74 条，51 条声明 `image`；**不在表里的一律降级为纯文本** |
| `opencode`（`dsh-opencode-zen`） | `listModels` 与 `resolveModel` 两处直接写死 `inputModalities: ['text']` | **所有模型都是纯文本** |

远端 catalog 虽然拿到了，但解析时只保留 `id` / `name` / `contextWindow` 三个字段，**上游的模态信息在解析阶段就被丢弃**，所以插件只能依赖那张必然过时的静态表。

结果就是：**原生多模态模型在 DSH 里被当成纯文本模型**，`read_image` 直接拒绝——哪怕模型本身完全支持图像。

好消息是 `llm.resolveModelInfo()` 每次都直接调 `registration.adapter.resolveModel(...)`（**无缓存**），所以在 adapter 实例上包一层就能修，不必改任何 vendor 包。

## 它做什么

- 不修改任何 vendor 包；
- 在 `llm/adapters-updated` 时给相关 provider 的 adapter 包一层 `resolveModel` / `listModels`；
- 把配置里列出的模型的 `inputModalities` **补上** `image`（只增不减，不覆盖上游已有声明）；
- 幂等：重复 apply 不会叠加包装；
- 配置按 **mtime 热加载**：改完 JSON 无需重启，也不用改模型设置，下一次模型解析就用新值；
- 配置损坏或文件缺失时静默降级为「不做任何覆盖」，不会把 LLM 调用搞崩；
- 与其它 provider 无关：既不在默认名单、也没在配置里出现的 provider 不会被包装。

## 配置

`$DSH_HOME/storages/multimodal-routes.json`

```json
{
  "providers": {
    "command-code": { "models": ["*space-bunny*"] },
    "opencode":     { "models": [] }
  }
}
```

- `models` 支持精确 id 与 `*` 通配，大小写不敏感；
- 空列表 = 机制已就位，但没声明任何多模态模型（钩子仍会挂上，日志里会说明）；
- 兼容旧写法 `{ "provider": "...", "models": [...] }`；
- 默认会钩住 `command-code` / `opencode` / `workbuddy` / `wb-bridge`，其它 provider id 在配置里写上也会被钩住。

## 风险

插件只让 DSH **相信**该模型能收图，**不验证上游是否真的接受 image content part**。

如果上游拒绝，表现是带图请求报错；把条目从配置里删掉即可回退，不影响其它模型。

## 测试

```powershell
node test\harness.test.cjs
```

离线复现真实失败路径（假适配器 + 硬编码表 + `["text"]` 兜底），覆盖：通配/精确命中、
原生多模态不被破坏、详情与列表一致、无关 provider 不被触碰、**配置热改无需事件**、
重复 apply 幂等、后加 provider 可被钩住、旧配置格式兼容、配置损坏/缺失安全降级。
