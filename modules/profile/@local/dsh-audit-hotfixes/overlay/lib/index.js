/**
 * @local/dsh-audit-hotfixes
 *
 * 2026-09 会话日志审查（D:\code\dsh_boom\BUG-REPORT.md / PATCHES.md）衍生的运行时热修插件。
 * 目标：让三项修复不依赖对 vendor 文件的直接改动——插件/核心更新冲刷掉原补丁后，
 * 本插件仍在 profile 的 @local 下持久生效。与已打的本体/vendor 补丁并存安全（判定幂等）。
 *
 * H1（对应 BUG-1，omo-adapter tool-pair-validator）：
 *   以 prepend 抢占 tools/pre-execute 最外层，先 next() 放行完整链条，
 *   仅当返回值为「tool-pair-validator 对幂等白名单工具的相同重复调用拒绝」时
 *   改判 {kind:"allow"}。ctx.tools.guard() 守卫层与 ask 审批流不受影响。
 * H2（对应 BUG-3，dsh-llm UNSUPPORTED_REASONING_EFFORT）：
 *   包装 llm 服务对象的 prepareCall：捕获该错误且请求确带 reasoningEffort 时，
 *   剥离 effort 参数原位重试一次（降级到路由模型默认）。覆盖所有调用方。
 * H4（对应 BUG-7，@linxin666/dsh-tool-describe-image）：
 *   tools/post-execute 上将 vendor 未打补丁时的误导性「未配置」报错
 *   （baseURL must be an absolute http(s) URL）改写为可操作指引，isError 语义保留。
 */
'use strict'

const name = 'audit-hotfixes'

/* H1: 与 omo-adapter 文件补丁相同的幂等白名单（两处并存互不冲突） */
const IDEMPOTENT_DUPLICATE_SAFE_TOOLS = new Set([
	'todo_write',
	'read',
	'glob',
	'grep',
	'list_agents',
	'job_list',
	'job_output',
	'get_goal',
	'list_pages',
	'take_snapshot',
	'browser_status',
	'browser_console',
	'mnemon_memory_bodies',
	'mnemon_document_search',
	'mnemon_recall',
	'omo_session_list',
	'omo_session_info',
	'omo_session_read',
	'omo_session_search',
	'omo_background_list',
	'cordis_inspect_list',
	'cordis_inspect_query',
	'cordis_inspect_self'
])
const DUPLICATE_DENY_PREFIX = 'tool-pair-validator: identical duplicate call to '

/* H4: describe-image 的误导性未配置报错（vendor 原版 spec() 校验路径） */
const DESCRIBE_IMAGE_TOOL = 'describe-image'
const MISLEADING_UNCONFIGURED = /baseURL must be an absolute/
const DESCRIBE_IMAGE_GUIDANCE =
	'describe-image: not configured — set baseURL + model + apiKey (or endpoints[]) in the ' +
	'"describe-image" settings section before calling this tool'

function apply(ctx) {
	/* H1: 幂等重复调用否决改写（最外层，prepend 抢位与加载顺序无关） */
	ctx.on('tools/pre-execute', async (exec, next) => {
		const decision = await next()
		if (
			decision !== void 0 &&
			decision.kind === 'deny' &&
			typeof decision.reason === 'string' &&
			decision.reason.startsWith(DUPLICATE_DENY_PREFIX) &&
			exec !== void 0 &&
			IDEMPOTENT_DUPLICATE_SAFE_TOOLS.has(exec.name)
		) {
			ctx.logger?.warn?.(`[audit-hotfixes] allowed idempotent duplicate ${exec.name} (tool-pair-validator veto)`)
			return { kind: 'allow' }
		}
		return decision
	}, { prepend: true })

	/* H4: describe-image 误导报错改写 */
	ctx.on('tools/post-execute', async (exec, result, next) => {
		const decision = await next()
		if (
			exec === void 0 ||
			exec.name !== DESCRIBE_IMAGE_TOOL ||
			result === void 0 ||
			!result.isError
		) return decision
		const message = result.error && result.error.message
		if (typeof message !== 'string' || !MISLEADING_UNCONFIGURED.test(message)) return decision
		ctx.logger?.warn?.(`[audit-hotfixes] rewrote misleading describe-image error: ${message}`)
		return {
			kind: 'accept',
			content: [{
				type: 'text',
				text: `${DESCRIBE_IMAGE_GUIDANCE} (original error: ${message})`
			}]
		}
	})

	/* H2: reasoning effort 降级包装（llm 服务重激活时 apply 会重跑，幂等） */
	const llm = ctx.llm
	if (llm && typeof llm.prepareCall === 'function' && !llm.__auditHotfixesEffortFallover) {
		const original = llm.prepareCall.bind(llm)
		llm.prepareCall = async (config, signal) => {
			try {
				return await original(config, signal)
			} catch (error) {
				if (
					error !== null && typeof error === 'object' &&
					error.code === 'UNSUPPORTED_REASONING_EFFORT' &&
					config !== void 0 && config.reasoningEffort !== void 0
				) {
					const { reasoningEffort, ...degraded } = config
					ctx.logger?.warn?.(`[audit-hotfixes] route ${config.provider}/${config.model} rejected reasoning effort "${reasoningEffort}"; retrying once without it`)
					return original(degraded, signal)
				}
				throw error
			}
		}
		llm.__auditHotfixesEffortFallover = true
		ctx.logger?.info?.('[audit-hotfixes] wrapped llm.prepareCall with reasoning-effort fallover')
	}
}

module.exports = { apply, name, inject: ['llm'] }
