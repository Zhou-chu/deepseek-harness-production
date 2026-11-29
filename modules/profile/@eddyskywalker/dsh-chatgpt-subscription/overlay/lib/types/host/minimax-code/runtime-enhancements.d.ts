/**
 * MiniMax Code 会话的运行时增强：参数修复、PTC 直调提醒、工具级失控守卫。
 *
 * 移植官方 `MiniMax-AI/minimax-code` 的三样东西，**只**对 MiniMax Code 这条
 * 线路生效：
 *
 * 1. **参数强转与修复**（官方 `edit-prepare-arguments.ts` / `input-validation.ts`）：
 *    模型把 `edits` 写成 JSON 字符串、把数字字段写成字符串、把数组包成
 *    `{"item": [...]}` —— 这些形状在 schema 校验处会直接失败。这里把它们改回
 *    本来的形状，**只做无损的改写**：数字字符串只在能无损还原成数字时才转，
 *    `"2.5"` 遇到 `integer` 不转，布尔字符串只在字面是 `"true"`/`"false"` 时才转。
 * 2. **PTC 直调提醒**：模型在 PTC 模式里直接调了原生工具（而不是在
 *    `run_code` 程序里调），提醒它改用 `run_code`。
 * 3. **工具级失控守卫**（官方 `packages/agent-modules/runaway-guard`）：同一
 *    次动作连续重复、同一个工具连续报同一族错误、连续轮询同一个后台任务而
 *    输出没变 —— 三种信号里挑一条，按官方文案提醒模型换个策略。
 *
 * ## 线路判定是结构探测
 *
 * 读 provider 的方式照抄本包既有的做法（见 `src/host/cache-warmup/install.ts`
 * 的 `cacheWarmupRouteOf` 与 `src/host/ptc-sdk-cache-guard.ts` 的
 * `readScopeProvider`）：会话请求头 → agent 的模型选择面 → agent 选项 → agent
 * 自身。不 import 任何宿主代次专属的类型，所以同一份代码在 0.1.2-alpha.5 到
 * 0.2.1-rc.3 上都装得上。
 *
 * ## 接线面
 *
 * - `ctx.tools.guard()`：参数修复。守卫**永远不拦**（返回 `undefined`）。
 * - `tools/pre-execute`：同一份参数修复，早一步做。
 * - `tools/post-execute`：直调提醒 + 失控守卫，都走 `additionalContexts`。
 * - `agent/pre-step` / `agent/disposed`：新的一轮用户输入重置连击计数。
 *
 * @module dsh-chatgpt-subscription/host/minimax-code/runtime-enhancements
 */
import { DEFAULT_REMIND_AFTER_OCCURRENCES, POLLING_TOOL_NAMES, renderExactActionRepeatReminder, renderPollingRepeatReminder, renderSameErrorFamilyReminder, type ToolRunawayGuard, type ToolRunawayGuardOptions, type ToolRunawayObservation, type ToolRunawayReminder, type ToolRunawaySignal, type ToolRunawaySignalKind } from '../common/tool-runaway.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** PTC 直调提醒。 */
        'minimax-direct-call-reminder': {
            kind: 'minimax-direct-call-reminder';
        } & {
            form?: 'notice';
            summary?: string;
        };
        /** 失控守卫提醒。 */
        'minimax-runaway-guard': {
            kind: 'minimax-runaway-guard';
        } & {
            form?: 'notice';
            summary?: string;
        };
    }
}
/** 本模块只对 MiniMax Code 这条线路生效。 */
export declare const MINIMAX_CODE_PROVIDER = "minimax-code";
/** 一次工具调用所属的线路。 */
export interface MinimaxSessionRoute {
    /** 当前会话被路由到的 provider id。 */
    readonly provider?: string;
    /** 当前会话标识。 */
    readonly sessionId?: string;
}
/**
 * 读一次工具调用所属的线路。
 *
 * provider 的四个来源按可靠性排序：**请求头快照**（唯一反映「已经真的路由到
 * 哪个 provider」的那一份）→ **模型选择面**（首步还没有请求头时唯一还能说出
 * 这一场走哪条线路的地方）→ **agent 选项**（还没发出请求时唯一的意图）→
 * **agent 自身的 provider 字段**（最后的兜底）。
 *
 * 每一处读取都独立 try/catch：任何一处抛错都只是「这一处读不到」，不改变
 * 其余来源的行为，也不让整次读取失败。
 *
 * @param agent - 事件里的调用方 agent。
 * @returns 线路信息；读不到的字段省略。
 */
export declare function minimaxSessionRouteOf(agent: unknown): MinimaxSessionRoute;
/**
 * 判断一次工具调用是不是 MiniMax Code 这条线路上的。
 * @param agent - 事件里的调用方 agent。
 * @returns 是 MiniMax Code 时为 true。
 */
export declare function isMinimaxSession(agent: unknown): boolean;
/**
 * 顶层已知的数字字段（没有 schema 时按字段名强转）。
 *
 * 这些是本宿主工具面里**本来就该是数字**的字段：模型把它们写成字符串时，
 * schema 校验会直接失败，而它们强转回来是**无损**的。
 */
export declare const NUMERIC_TOOL_FIELDS: readonly string[];
/**
 * 顶层已知的布尔字段（没有 schema 时按字段名强转）。
 *
 * 只有字面 `"true"` / `"false"` 才转：别的写法（`"1"`、`"yes"`）在布尔
 * 字段上是**有歧义**的，转过去等于替模型猜了一个开关的状态。
 */
export declare const BOOLEAN_TOOL_FIELDS: readonly string[];
/** 一次参数修复的结果。 */
export interface MinimaxArgumentRepair {
    /** 修复后的参数；没有修复时与传入值等价。 */
    readonly value: unknown;
    /** 修复项的名字，按发生顺序。 */
    readonly fixes: string[];
}
/**
 * 修复一次工具调用的参数。
 *
 * 三步，顺序固定：
 *
 * 1. **`edits` 字符串解析**（官方 `edit-prepare-arguments.ts`）：`edits` 是
 *    JSON 字符串时解析回数组。解析失败就**原样留着**，让 schema 校验照常报错
 *    ——在这里猜一个数组比不猜更糟。
 * 2. **按 schema 强转**（官方 `direct-call-arguments.ts` / `input-validation.ts`）：
 *    `item_wrapper` 拆包、数字字符串转数字、布尔字符串转布尔，并递归进
 *    `properties` 与 `items`。
 * 3. **按字段名强转**：**没有传 schema** 时才做，因为那时唯一的依据就是字段名。
 *
 * 入参**不被修改**：返回值是一份新对象。
 *
 * @param toolName - 工具名（只用于日志与将来按工具定制规则）。
 * @param args - 原始参数。
 * @param schema - 该工具的 JSON Schema（参数面），可选。
 * @returns 修复后的参数与修复项列表。
 */
export declare function repairMinimaxToolArguments(toolName: string, args: unknown, schema?: unknown): MinimaxArgumentRepair;
/**
 * 直接调用需要提醒的工具名。
 *
 * 这些是**原生**工具：在 PTC 模式里模型只能直接调 `run_code`，原生工具要
 * 从 `run_code` 程序里调。
 */
export declare const DIRECT_CALL_REMINDER_TOOLS: readonly string[];
/**
 * 渲染 PTC 直调提醒。
 *
 * 文案与官方 `direct-call-reminder.ts` 同形：
 *
 * ```text
 * <system-reminder>
 * Do not call read directly in this turn. Call it inside run_code: await tools.read({ file_path: "README.md" }). Put your next tool calls in one run_code program.
 * </system-reminder>
 * ```
 *
 * @param toolNames - 被直接调用的工具名。
 * @returns 提醒正文。
 */
export declare function renderDirectCallReminder(toolNames: readonly string[]): string;
/** 失控守卫能识别的信号。 */
export type MinimaxRunawaySignalKind = ToolRunawaySignalKind;
/** 一次工具执行的可观察事实。 */
export type MinimaxRunawayObservation = ToolRunawayObservation;
/** 一条要注入模型的提醒。 */
export type MinimaxRunawayReminder = ToolRunawayReminder;
/** 守卫观察到的一次信号。 */
export type MinimaxRunawaySignal = ToolRunawaySignal;
/** 工具级失控守卫。 */
export type MinimaxRunawayGuard = ToolRunawayGuard;
/** 失控守卫选项。 */
export type MinimaxRunawayGuardOptions = ToolRunawayGuardOptions;
export { DEFAULT_REMIND_AFTER_OCCURRENCES, POLLING_TOOL_NAMES, renderExactActionRepeatReminder, renderPollingRepeatReminder, renderSameErrorFamilyReminder, };
/**
 * 造一台 MiniMax Code 会话的工具级失控守卫（实现已下沉至共享内核 `tool-runaway.ts`）。
 *
 * @param options - 守卫选项。
 * @returns 守卫。
 */
export declare function createMinimaxRunawayGuard(options?: MinimaxRunawayGuardOptions): MinimaxRunawayGuard;
/** 本模块读得到的宿主上下文（结构化类型，不绑定具体 SDK 版本）。 */
export interface MinimaxRuntimeEnhancementsContext {
    /** Cordis 的副作用登记。 */
    effect?<T>(execute: () => T, label?: string): unknown;
    /** Cordis 的事件总线。 */
    on?(event: string, listener: (...args: never[]) => unknown): () => void;
    /** 服务查找：**调用时**读可选服务。 */
    get?(name: string): unknown;
    /** 工具注册面（没走 `get` 时的兜底读法）。 */
    readonly tools?: unknown;
}
/**
 * 判断一个会话是不是处于 PTC 模式（模型只能直接调 `run_code`）。
 *
 * 三个来源，按可靠性排序：
 *
 * 1. **注册表自己的判定面**（结构探测 `modeFor`）：这是宿主真正用来决定
 *    「这个作用域是 native 还是 ptc」的那一个函数，读到的就是事实。
 * 2. **保留通道的可见性**（公开 API `get('run_code', scope)`）：`run_code` 这条
 *    传输通道只对 PTC 作用域可见，所以「能不能查到它」就是同一个问题的公开问法。
 * 3. **agent 自己声明的呈现模式**：宿主选项里直接写了 `ptc` 时的兜底。
 *
 * 读不出来时**当作不是 PTC**：提醒是加法，不是减法，宁可少提醒也不要在
 * native 会话里催模型去用 `run_code`。
 *
 * @param agent - 调用方 agent。
 * @param tools - 工具注册面。
 * @returns 处于 PTC 模式时为 true。
 */
export declare function isPtcSessionOf(agent: unknown, tools: unknown): boolean;
/**
 * 判断一次工具执行是不是「模型直接调了原生工具」。
 *
 * 直接调用的判据是**没有父调用**：嵌套调用（`run_code` 程序里的子调用）带
 * 父标记，直接调用不带。DSH 用 `parent` 这枚不透明令牌，官方 minimax-code
 * 用 `parentToolCallId`，两个都认。
 *
 * @param exec - 工具执行。
 * @returns 直接调用时为 true。
 */
export declare function isDirectToolCall(exec: unknown): boolean;
/**
 * 读一次执行是不是「模型直接调了需要提醒的原生工具」。
 * @param exec - 工具执行。
 * @returns 工具名；不是这类调用时为 undefined。
 */
export declare function directCallToolNameOf(exec: unknown): string | undefined;
/**
 * 装上 MiniMax Code 的运行时增强。
 *
 * @param ctx - 宿主插件上下文。
 * @param options - 增强选项。
 * @returns 卸载函数。
 */
export declare function installMinimaxRuntimeEnhancements(ctx: MinimaxRuntimeEnhancementsContext, options?: {
    remindAfterOccurrences?: number;
    runawayEnabled?: () => boolean;
}): () => void;
//# sourceMappingURL=runtime-enhancements.d.ts.map