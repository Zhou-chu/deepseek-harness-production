'use strict'

/**
 * @local/dsh-multimodal-routes
 *
 * 让 DSH 正确识别「实际支持图像输入、但上游适配器没登记」的模型。
 *
 * 背景（2026-10-02 实测 0.2.0-rc.2）：
 *   1. 多个 provider 适配器的模态判定不查远端数据，而是查**编译期硬编码表**：
 *        - dsh-chatgpt-subscription（command-code）：
 *          `commandCodeModelDef(modelId)?.inputModalities ?? ["text"]`，
 *          实测表内 74 条、51 条声明 image，不在表里的一律降级为纯文本；
 *        - dsh-opencode-zen（opencode）：listModels 与 resolveModel 两处都
 *          直接写死 `inputModalities: ['text']`。
 *   2. 远端 catalog 虽可拿到，但解析时只保留 id / name / contextWindow，
 *      上游的模态信息在解析阶段就被丢弃，因此只能依赖那张必然过时的表。
 *   3. dsh-tool-fs 的 read_image 会先问 `llm.resolveModelInfo()`，只要
 *      inputModalities 不含 "image" 就直接拒绝 —— 原生多模态模型在 DSH
 *      里被当成纯文本模型。
 *
 * 本插件不修改任何 vendor 包：它只在 adapter 实例上包一层
 * resolveModel / listModels，把配置里列出的模型补上 image 模态。
 * llm.resolveModelInfo 每次都直接调用 adapter.resolveModel（无缓存），
 * 因此补丁在注册后立即生效。
 *
 * 配置：$DSH_HOME/storages/multimodal-routes.json
 *   {
 *     "providers": {
 *       "command-code": { "models": ["*space-bunny*"] },
 *       "opencode":     { "models": [] }
 *     }
 *   }
 * 兼容旧写法 { "provider": "...", "models": [...] }。models 支持精确 id 与
 * * 通配；空列表表示「该 provider 的机制已就位，但尚未声明任何多模态模型」。
 *
 * 配置按 mtime 热加载：改完 JSON 无需重启，也不用改模型设置，下一次模型
 * 解析就用新值（mtime 与 size 不变时零 I/O）。
 *
 * 风险：插件只让 DSH「相信」某模型能收图，不验证上游是否真的接受 image
 * content part。若上游拒绝，表现为带图请求报错，把条目删掉即可回退。
 */

const fs = require('node:fs')
const path = require('node:path')

const name = 'multimodal-routes'

const CONFIG_BASENAME = 'multimodal-routes.json'

/**
 * Wrappers are installed for these provider ids whether or not the config file
 * lists them, so naming a new provider in the config later needs no restart.
 * Any other provider id can still be hooked by listing it in "providers".
 */
const DEFAULT_PROVIDERS = ['command-code', 'opencode', 'workbuddy', 'wb-bridge']

/** Normalize both the multi-provider and the legacy single-provider shape. */
function parseConfig(raw) {
	const providers = new Map()
	if (raw === null || typeof raw !== 'object') return providers
	if (raw.providers !== null && typeof raw.providers === 'object') {
		for (const [provider, entry] of Object.entries(raw.providers)) {
			const models = Array.isArray(entry) ? entry : (entry !== null && typeof entry === 'object' && Array.isArray(entry.models)) ? entry.models : []
			providers.set(provider, models.filter((m) => typeof m === 'string'))
		}
		return providers
	}
	// legacy single-provider shape
	if (typeof raw.provider === 'string') {
		const models = Array.isArray(raw.models) ? raw.models : []
		providers.set(raw.provider, models.filter((m) => typeof m === 'string'))
	}
	return providers
}

let configCache = { key: null, providers: new Map() }

/**
 * Configured allowlist for one provider, reloaded whenever the config file
 * changes. Returns undefined when the provider is not configured at all, and
 * an empty array when it is configured with no models.
 */
function configEntry(provider) {
	const home = process.env.DSH_HOME
	if (!home) return undefined
	const file = path.join(home, 'storages', CONFIG_BASENAME)
	let key
	try {
		const stat = fs.statSync(file)
		key = `${stat.mtimeMs}:${stat.size}`
	} catch {
		return undefined
	}
	if (key !== configCache.key) {
		try {
			configCache = { key, providers: parseConfig(JSON.parse(fs.readFileSync(file, 'utf8'))) }
		} catch {
			return undefined
		}
	}
	return configCache.providers.get(provider)
}

/** Exact id, or a * wildcard pattern. Case-insensitive. */
function matches(pattern, modelId) {
	const wanted = pattern.toLowerCase()
	const actual = String(modelId).toLowerCase()
	if (!wanted.includes('*')) return wanted === actual
	const escaped = wanted.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
	return new RegExp(`^${escaped}$`).test(actual)
}

function apply(ctx) {
	const llm = ctx.llm
	if (llm === undefined) return

	const patch = () => {
		if (llm.adapters === undefined || llm.adapters === null) return
		const hooked = new Set()

		for (const registration of llm.adapters.values()) {
			const adapter = registration && registration.adapter
			const providerId = registration && registration.provider && registration.provider.id
			if (adapter === undefined || typeof adapter.resolveModel !== 'function') continue
			if (providerId === undefined) continue
			if (!DEFAULT_PROVIDERS.includes(providerId) && configEntry(providerId) === undefined) continue
			hooked.add(providerId)
			if (adapter.__multimodalPatched === true) continue

			const promote = (info) => {
				if (info === undefined || info === null) return info
				const list = Array.isArray(info.inputModalities) ? info.inputModalities : []
				if (list.includes('image')) return info
				const allowed = (configEntry(providerId) ?? []).some((pattern) => matches(pattern, info.id))
				if (!allowed) return info
				return { ...info, inputModalities: [...list, 'image'] }
			}

			const originalResolveModel = adapter.resolveModel.bind(adapter)
			adapter.resolveModel = async (provider, modelId, signal) => promote(await originalResolveModel(provider, modelId, signal))

			const originalListModels = typeof adapter.listModels === 'function' ? adapter.listModels.bind(adapter) : undefined
			if (originalListModels !== undefined) {
				adapter.listModels = async (...rest) => (await originalListModels(...rest)).map(promote)
			}

			adapter.__multimodalPatched = true
		}

		for (const providerId of hooked) {
			const models = configEntry(providerId) ?? []
			ctx.logger.info(
				models.length === 0
					? `[multimodal-routes] provider "${providerId}" hooked with an empty override list; add model ids to $DSH_HOME/storages/${CONFIG_BASENAME}`
					: `[multimodal-routes] provider "${providerId}" patched with ${models.length} multimodal override(s): ${models.join(', ')}`,
			)
		}
	}

	ctx.on('llm/adapters-updated', patch)
	patch()
}

module.exports = { apply, inject: ['llm'], name }