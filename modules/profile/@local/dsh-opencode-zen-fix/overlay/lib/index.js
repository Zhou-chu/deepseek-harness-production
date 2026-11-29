/**
 * @local/dsh-opencode-zen-fix
 *
 * dsh-opencode-zen (v0.1.0) 的 OpenCodeZenAdapter 实现了 providerInfo /
 * listModels / resolveModel / stream，但缺少新版 dsh-llm 调用路径必需的
 * prepareCall 方法。新版 LlmRuntime.prepareCall 与 adapterStream 都会调用
 * registration.adapter.prepareCall(...)，缺失时直接报
 * "registration.adapter.prepareCall is not a function"，导致 opencode 提供商的
 * 所有对话失败。
 *
 * 本插件按 dsh-llm 的 LlmAdapter 基类默认实现（resolveModel + stream 包装）
 * 注入该方法；监听 llm/adapters-updated 事件，保证 settings 热更新引发
 * adapter 重注册后补丁仍然存在。不修改任何 vendor 包。
 */
'use strict'

const name = 'opencode-zen-fix'

function apply(ctx) {
  const llm = ctx.get('llm')
  if (llm === undefined) return

  const patch = () => {
    const registration = llm.adapters && llm.adapters.get('opencode')
    const adapter = registration && registration.adapter
    if (adapter === undefined || typeof adapter.prepareCall === 'function') return
    if (typeof adapter.resolveModel !== 'function' || typeof adapter.stream !== 'function') {
      ctx.logger.warn('[opencode-zen-fix] opencode adapter lacks resolveModel/stream; skipping patch')
      return
    }
    adapter.prepareCall = async (provider, model, signal) => ({
      model: await adapter.resolveModel(provider, model, signal),
      stream: (options) => adapter.stream(options),
    })
    ctx.logger.info('[opencode-zen-fix] injected prepareCall into OpenCodeZenAdapter')
  }

  ctx.on('llm/adapters-updated', patch)
  patch()
}

module.exports = { apply, name }
