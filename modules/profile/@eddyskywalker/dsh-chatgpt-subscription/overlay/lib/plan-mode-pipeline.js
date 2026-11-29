import { defineTool } from "@deepseek-ai/dsh-tools";
//#region src/entry-plan-mode-pipeline.ts
/** Loader 行名；preset 里的行 id 与模块说明符另由 preset 文件决定。 */
const name = "dsh-chatgpt-subscription-plan-mode-pipeline";
/**
* 静态 `inject` 为空，这一行**不因缺服务而挂不上**。
*
* 空数组不等于「不等任何东西」：等 `planMode` 发生在 `apply()` 里的运行时
* `ctx.inject(['planMode'], …)`，服务一到就注册两个工具，永不到达就零注册。
* `tools`、`agents` 仍在调用时用 `ctx.get()` 探测。两者都不影响 preset 里其他行
* 的挂载。
*/
const inject = [];
/** 进入计划模式的工具名。冻结契约的一部分，不要改动。 */
const ENTER_PLAN_MODE_TOOL = "enter_plan_mode";
/** 放弃规划（不交计划）的工具名。冻结契约的一部分，不要改动。 */
const LEAVE_PLAN_MODE_TOOL = "leave_plan_mode";
/**
* 真正的审批出口。这一行只**提及**它，不注册、不替换、不代理。
*
* harness 的 plan-mode 服务自己把它按「本步是否处于计划模式」逐步准入（见
* `packages/plan/plan-mode/src/index.ts`），这里再注册一份同名工具会让宿主
* 启动直接失败。
*/
const APPROVAL_EXIT_TOOL = "exit_plan_mode";
/** 开关键名。冻结契约的一部分：profile、设置卡片与新入口共用这一个键。 */
const SETTINGS_KEY = "planModePipeline";
/**
* 这一行的结构化错误。
*
* 不 extends harness 的 `HarnessError`：那个基类在更老的代上不一定存在，而错误码
* 只需要一个字符串字段就够调用方判断。
*/
var PlanModePipelineError = class extends Error {
	/** 稳定错误码，供调度者/测试判断分支。 */
	code;
	/**
	* @param message - 给模型看的完整文案。
	* @param code - 稳定错误码。
	*/
	constructor(message, code) {
		super(message);
		this.name = "PlanModePipelineError";
		this.code = code;
	}
};
/**
* 开关递交槽位的 global symbol。
*
* 走 global symbol 而不是模块级变量，理由与本包 `host/progress-updates/index.ts`
* 的单实例登记表相同：摆渡的两端是**两个 bundle 里的模块实例**（核心行
* `lib/index.js` 与这一行 `lib/plan-mode-pipeline.js`），同一个包也可能被装上两份
* （npm 拷贝 + 仓库 link）。模块级变量在"两份实例"下永远对接不上 —— 那时核心行写
* 自己的副本、这一行读自己的副本，开关就静默失效；进程级登记表没有这个问题。
*/
const SETTINGS_SLOT = Symbol.for("dsh-chatgpt-subscription.plan-mode-pipeline.settings");
/**
* 由核心入口在挂载时调用，把 `planModePipeline` 的读取面交给这一行。
*
* 幂等：重复递交以最后一次为准（核心行重挂时活引用会换一份新的）。
* @param read - 每次调用都重读当前开关值（活引用：设置保存后下一步生效）。
*/
function attachPlanModePipelineSettings(read) {
	globalThis[SETTINGS_SLOT] = read;
}
/**
* 读当前挂着的读取面。
* @returns 核心行递交过的读取函数；还没递交（或递交的不是函数）时 undefined。
*/
function attachedReader() {
	const candidate = globalThis[SETTINGS_SLOT];
	return typeof candidate === "function" ? candidate : void 0;
}
/**
* 当前开关值，默认**开启**。
*
* 与「进展更新」行刻意不同的一点：那边在没有设置时**等**（用一个写死的默认值
* 假装在跑会让「设置显示打开」与「实际没挂」同时成立）。这里不能等——这一行挂在
* **preset** 里，按会话挂载；核心行若被用户单独关掉，等下去的结果是这一行静默地
* 一个工具都不注册，而设置面板上根本不存在一个「关掉的开关」供人对账。所以缺设置
* 时按默认值（开）工作。
*
* @returns 开关是否打开。
*/
function readPlanModePipelineEnabled() {
	const read = attachedReader();
	if (read === void 0) return true;
	try {
		return read() !== false;
	} catch {
		return true;
	}
}
/**
* 把核心行的配置解析成开关值。
*
* 沿 volatile 活引用取当前值，所以设置保存后立刻生效。
* @param config - 核心入口收到的插件配置（活引用或普通值）。
* @returns 是否启用；缺省与非法值都按默认值（开）处理。
*/
function resolvePlanModePipelineEnabled(config) {
	const field = config?.planModePipeline;
	if (field === void 0 || field === null) return true;
	if (typeof field === "object" && typeof field.get === "function") return field.get() !== false;
	return field !== false;
}
/**
* 调用时读一个可选服务。
* @param ctx - 宿主上下文。
* @param service - 服务名。
* @returns 服务实例；不存在或读取抛错时 undefined。
*/
function serviceOf(ctx, service) {
	const read = ctx.get;
	if (typeof read !== "function") return void 0;
	try {
		return read.call(ctx, service);
	} catch {
		return;
	}
}
/**
* 记一条 info 日志。日志服务缺席时安静跳过——这一行不该因为日志而失败。
* @param ctx - 宿主上下文。
* @param message - 日志正文。
*/
function logInfo(ctx, message) {
	const logger = ctx.logger;
	try {
		logger?.info(message);
	} catch {}
}
/** 调用方不是存活根的完整文案。 */
const NOT_LIVE_TEXT = "plan mode control requires the exact live calling agent for this session; this session no longer owns the caller, so no plan was entered or left here";
/** 调用方是子代理时的完整文案（要求把未决决定带回调度者）。 */
const DELEGATED_TEXT = "plan mode control is unavailable while the calling agent is owned by another live agent; include the unresolved question or decision in the child agent's final result for the dispatcher, and let the dispatcher enter or leave plan mode";
/**
* 校验调用方是这个会话**现在的**那个存活根 agent，按宿主所能提供的信息**三级降级**：
*
* 1. `agents` 在且调用方存活：
*    - `0.2.2-rc.2+`：优先读持久会话头 `agent.session.header.origin === 'subagent'`（对齐
*      官方 `user-questions` / `action-cards` 的 `assertLiveRoot`），以及 `subagents.rootOf(agent)`；
*    - `0.2.0` ~ `0.2.2-rc.1`：读 `agents.roots()`；
*    只要任一信号确认不是根，就抛 `DELEGATED_CALLER`。
* 2. `agents` 在，但既无会话血缘/`subagents.rootOf`、也无 `roots`（老代）—— 只判存活
*    （`agents.get(id) === agent`）就放行：判不了根不等于确认是子代理，而 `planMode.set()`
*    本身不需要根身份。
* 3. `agents` 服务缺失 —— 存活与根都无从判定，直接放行（同样不需要 agents）。
*
* @param ctx - 宿主上下文。
* @param agent - `exec.agent`。
* @throws {PlanModePipelineError} `CALLER_MISSING` / `CALLER_NOT_LIVE` / `DELEGATED_CALLER`。
*/
function assertLiveRoot(ctx, agent) {
	if (agent === void 0 || agent === null) throw new PlanModePipelineError("plan mode control needs a calling agent, but this call carries none; a plan is entered and left by the dispatcher that owns the session", "CALLER_MISSING");
	const agents = serviceOf(ctx, "agents");
	if (agents === void 0) return;
	const id = agent.id;
	let current;
	try {
		current = typeof id === "string" ? agents.get?.(id) : void 0;
	} catch {
		current = void 0;
	}
	if (current !== agent) throw new PlanModePipelineError(NOT_LIVE_TEXT, "CALLER_NOT_LIVE");
	if (agent.session?.header?.origin === "subagent") throw new PlanModePipelineError(DELEGATED_TEXT, "DELEGATED_CALLER");
	const subagents = serviceOf(ctx, "subagents");
	if (typeof subagents?.rootOf === "function") {
		let root;
		try {
			root = subagents.rootOf(agent);
		} catch (error) {
			if (typeof error === "object" && error !== null && error.code === "UNAUTHORIZED") throw new PlanModePipelineError(DELEGATED_TEXT, "DELEGATED_CALLER");
			root = void 0;
		}
		if (root !== void 0 && root !== agent) throw new PlanModePipelineError(DELEGATED_TEXT, "DELEGATED_CALLER");
	}
	let roots;
	if (typeof agents.roots === "function") try {
		roots = agents.roots.call(agents);
	} catch {
		roots = void 0;
	}
	if (!Array.isArray(roots)) return;
	if (!roots.includes(agent)) throw new PlanModePipelineError(DELEGATED_TEXT, "DELEGATED_CALLER");
}
/**
* `enter_plan_mode` 的模型侧描述。
*
* **刻意压到 380 字符以内。** 工具描述与 system 段一样，每一步都随请求重发，是计划
* 模式期间**每一步都在付**的常驻开销（Kimi 线路按内容前缀命中，进入计划模式那一步
* 工具表一变，前缀必然重建一次；但重建之后，每一步还要为这些字节付输入费）。所以
* 这里只留「能不能调用」的四条判定：只有调度模式用；只有 L2-Governed 且 R-G 访谈收敛后才可
* 调用；进入这一步**只完成进入**；L0/L1/L2-Clear 或访谈未收敛时不得调用。
*
* 探索纪律、决策完备清单、`exit_plan_mode` 唯一最后调用、打回循环都搬到
* `enterResultText()` 的工具返回里：工具结果是**末尾追加**，不破坏前缀，且比描述便宜。
*/
const ENTER_DESCRIPTION = "Enter plan mode for the rest of this session. Dispatch mode only: call it only once the task is triaged L2-Governed and the R-G interview has converged (frontier empty, all open decisions answered). This step completes only the entry; exploring and writing the plan happen in your next step. Never call it for L0/L1/L2-Clear or while a frontier question is open.";
/**
* `leave_plan_mode` 的模型侧描述。
*
* 同样压短（≤ 220 字符），只留两条别人替代不了的：它不是审批出口（审批出口是官方的
* `exit_plan_mode`）；只在用户**明确**表示不做计划时用。
*/
const LEAVE_DESCRIPTION = "Leave plan mode without submitting a plan. Dispatch mode only: use it only when the user explicitly says no plan is wanted. It is NOT the approval exit—exit_plan_mode is; leaving approves nothing.";
/** 开关关着时 execute 返回的标记。 */
const DISABLED_TRANSITION = "disabled";
/**
* 把 `ctx.planMode.set()` 的返回值规整成字符串。
* @param value - 服务返回值。
* @returns 字符串动作；非字符串时按 `unknown` 转述。
*/
function transitionText(value) {
	return typeof value === "string" && value !== "" ? value : "unknown";
}
/**
* 当前计划模式服务；缺了就是 undefined（老宿主、或这一行挂载后被拆除）。
* @param ctx - 宿主上下文。
* @returns 服务实例或 undefined。
*/
function planModeOf(ctx) {
	return serviceOf(ctx, "planMode");
}
/**
* 取一次计划模式服务，缺了就报可执行的错。
* @param ctx - 宿主上下文。
* @returns 服务实例。
* @throws {PlanModePipelineError} `PLAN_MODE_UNAVAILABLE`。
*/
function requirePlanMode(ctx) {
	const controller = planModeOf(ctx);
	if (controller === void 0) throw new PlanModePipelineError("the plan-mode service left this session after the pipeline mounted; ask the user to restart the session and present the plan through exit_plan_mode instead", "PLAN_MODE_UNAVAILABLE");
	return controller;
}
/**
* 等一组服务到达，到齐后调一次 `onArrive`。
*
* 老代 cordis 上 `ctx.inject` 不一定存在；不是函数时返回 false，由调用方退化回
* 「apply 时探测一次」。回调拿到的 scope 这里**故意不用**：注册挂在行自己的 ctx
* 上，这样服务在这之后消失时两个工具仍在，调用时报 `PLAN_MODE_UNAVAILABLE`，
* 而不是变成「未知工具」。
* @param ctx - 宿主上下文。
* @param services - 要等的服务名。
* @param onArrive - 服务到齐后调用一次。
* @returns 是否订上了注入。
*/
function whenServicesArrive(ctx, services, onArrive) {
	const inject = ctx.inject;
	if (typeof inject !== "function") return false;
	inject.call(ctx, services, () => {
		onArrive();
	});
	return true;
}
/**
* 挂载「计划模式管线」这一行。
*
* 注册**由服务到达驱动**：`ctx.inject(['planMode'], …)` 在计划模式服务可用时调
* `registerTools`。服务永不到达（老代 harness、或部署方没在这一行所在组里装
* plan-mode）时零注册、不抛错，preset 照常挂载。
*
* ## 为什么不是「apply 时探测一次」
*
* cordis 里**行序 ≠ apply 顺序**：本行静态 `inject` 为空，会被立即 apply；同组里
* 排在它前面的 plan-mode 行要等 tools/systemPrompt/sessionProjections/agents 到齐
* 才 apply。于是「apply 时探测一次」总是先跑，`ctx.get('planMode')` 必然 undefined，
* 零注册看起来像降级成功，实际是把两个工具永久摘掉了。改成等服务到达再注册后，
* 两行谁先挂都不影响。
* @param ctx - 这一行自己的上下文（agent plane：每个会话一份）。
*/
function apply(ctx) {
	/** 已注册就不再注册：依赖服务变化时 cordis 会拆掉注入回调再跑一遍。 */
	let mounted = false;
	/** 服务到达后（以及老代 fallback 里）执行的挂载主体。 */
	const mount = () => {
		if (mounted) return;
		mounted = true;
		registerTools(ctx);
	};
	if (whenServicesArrive(ctx, ["planMode"], mount)) {
		Promise.resolve().then(() => {
			if (mounted || planModeOf(ctx) !== void 0) return;
			logInfo(ctx, "[dsh-chatgpt-subscription] plan-mode pipeline waiting for the planMode service: enter_plan_mode/leave_plan_mode are registered once it arrives");
		});
		return;
	}
	if (planModeOf(ctx) === void 0) {
		logInfo(ctx, "[dsh-chatgpt-subscription] plan-mode pipeline inactive: this host exposes no planMode service, so enter_plan_mode/leave_plan_mode were not registered");
		return;
	}
	mount();
}
/**
* 注册两个工具，只在计划模式服务确认可用后调用一次。
*
* 缺 `tools` 时零注册 + 一条 info 日志：注册面本身缺席时什么都不做，preset 照常挂载。
* @param ctx - 这一行自己的上下文。
*/
function registerTools(ctx) {
	const tools = serviceOf(ctx, "tools");
	if (tools === void 0) {
		logInfo(ctx, "[dsh-chatgpt-subscription] plan-mode pipeline inactive: this host exposes no tools service, so enter_plan_mode/leave_plan_mode were not registered");
		return;
	}
	/**
	* 逐步准入判定：开关关着就不把这个工具放进这一步的声明里。
	*
	* 新代 harness 会按这一步调用它；老代的 `register` 忽略第二个参数，那时开关由
	* 两个 execute 里的同一次判定兜住（见 `readPlanModePipelineEnabled()`）。
	*/
	const admission = () => readPlanModePipelineEnabled();
	/**
	* 把一个工具登记进 tools 服务，并让它在整行卸载时自动注销。
	* @param definition - 工具定义。
	*/
	const register = (definition) => {
		ctx.effect(() => tools.register(definition, { when: admission }), "dsh-chatgpt-subscription: " + definition.name + " tool");
	};
	register(defineTool({
		name: ENTER_PLAN_MODE_TOOL,
		description: ENTER_DESCRIPTION,
		parameters: {},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					active: {
						type: "boolean",
						required: true,
						description: "Whether plan mode is now in effect for this session."
					},
					transition: {
						type: "string",
						required: true,
						description: "What the plan-mode service reported (committed, queued, cancelled, noop), or disabled when the pipeline switch is off."
					}
				}
			},
			render(_args, value) {
				return [{
					type: "text",
					text: enterResultText(value)
				}];
			}
		},
		async execute(_args, exec) {
			if (!readPlanModePipelineEnabled()) return {
				active: false,
				transition: DISABLED_TRANSITION
			};
			const agent = exec.agent;
			assertLiveRoot(ctx, agent);
			const transition = transitionText(requirePlanMode(ctx).set(agent, true));
			return {
				active: transition === "committed" || transition === "queued" || transition === "cancelled" || transition === "noop",
				transition
			};
		}
	}));
	register(defineTool({
		name: LEAVE_PLAN_MODE_TOOL,
		description: LEAVE_DESCRIPTION,
		parameters: { reason: {
			type: "string",
			description: "Optional short note on why planning is abandoned (for example \"the user dropped the task\"). It is recorded with this call; do not put a plan here."
		} },
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					active: {
						type: "boolean",
						required: true,
						description: "Whether plan mode is still in effect (normally false)."
					},
					transition: {
						type: "string",
						required: true,
						description: "What the plan-mode service reported (committed, queued, cancelled, noop), or disabled when the pipeline switch is off."
					}
				}
			},
			render(_args, value) {
				return [{
					type: "text",
					text: leaveResultText(value)
				}];
			}
		},
		async execute(_args, exec) {
			if (!readPlanModePipelineEnabled()) return {
				active: false,
				transition: DISABLED_TRANSITION
			};
			const agent = exec.agent;
			assertLiveRoot(ctx, agent);
			return {
				active: false,
				transition: transitionText(requirePlanMode(ctx).set(agent, false))
			};
		}
	}));
}
/**
* `enter_plan_mode` 返回给模型的正文——计划模式期间**详细指引的唯一常驻落点**。
*
* 为什么搬到这里：工具描述与 system 段每一步都随请求重发，而工具结果是**末尾追加**，
* 不改变已发前缀。所以探索纪律、决策完备清单、`exit_plan_mode` 作为该轮唯一且最后
* 的调用、打回循环、批准前不实施，全部放在这里——进入之后的每一步都还看得到它，
* 而代价只付一次。
*
* 体量上限由 test/plan-mode-pipeline.test.ts 断言：正常分支正文 ≤ 1400 字符。
* @param result - 切换结果。
* @returns 模型看到的文本。
*/
function enterResultText(result) {
	if (result.transition === DISABLED_TRANSITION) return "The plan-mode pipeline is disabled in this session (the planModePipeline switch is off), so plan mode was not entered. Ask the user to enable it, or plan without plan mode.";
	return (result.transition === "committed" || result.transition === "queued" ? "Plan mode entry recorded (" + result.transition + ")." : "Plan mode was already in effect (" + result.transition + "); nothing changed in this step.") + " This step only completes the entry: do not explore, plan, dispatch, or implement anything else now. From your NEXT step, inside Plan Mode: (1) explore read-only — reads, searches and static checks only, preferring existing functions and patterns; never edit or write files, mutate config, or run formatters, codegen or any command that rewrites tracked files; dispatch read-only subagents only on routes returned by list_subagent_models (R2). (2) write a decision-complete plan: goal and success criteria; changes grouped by subsystem; public API, schema and data-flow changes; boundaries and failure modes; test strategy; acceptance criteria; explicit assumptions — enough that an executor needs no further design decisions. (3) submit it through ONE code_run program whose only sub-call is exit_plan_mode; that code_run is the sole and final top-level tool call of that turn; never paste the plan into a chat reply and never ask \"should I proceed?\" in prose or via tools.ask_user_question inside code_run. If the plan is rejected, fold the feedback in and submit it again via exit_plan_mode inside code_run: a rejection keeps you in Plan Mode, it is not an exit. exit_plan_mode inside code_run is the only approval exit: implement nothing and dispatch nothing before approval, and leave_plan_mode abandons planning without approving anything.";
}
/**
* `leave_plan_mode` 返回给模型的正文。
* @param result - 切换结果。
* @returns 模型看到的文本。
*/
function leaveResultText(result) {
	if (result.transition === DISABLED_TRANSITION) return "The plan-mode pipeline is disabled in this session (the planModePipeline switch is off), so plan mode was not left. Ask the user to enable it if you need to leave plan mode explicitly.";
	return "Left plan mode without submitting a plan (" + result.transition + "). Nothing was reviewed or approved: this is the abandon path, not the approval exit. exit_plan_mode is the only way to present a plan and leave plan mode; if you still intend to plan, re-enter with enter_plan_mode and submit the plan through exit_plan_mode.";
}
//#endregion
export { APPROVAL_EXIT_TOOL, ENTER_DESCRIPTION, ENTER_PLAN_MODE_TOOL, LEAVE_DESCRIPTION, LEAVE_PLAN_MODE_TOOL, PlanModePipelineError, SETTINGS_KEY, apply, attachPlanModePipelineSettings, enterResultText, inject, leaveResultText, name, readPlanModePipelineEnabled, resolvePlanModePipelineEnabled };
