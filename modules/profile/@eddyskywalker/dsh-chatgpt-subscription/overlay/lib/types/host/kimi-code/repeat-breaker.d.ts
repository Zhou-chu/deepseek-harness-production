/**
 * Kimi Code 会话的「重复刹车」（Repeat Breaker）。
 *
 * 移植官方 MoonshotAI/kimi-code 的 AgentToolDedupeService
 * (packages/agent-core-v2/src/agent/toolDedupe/toolDedupeService.ts) 里的
 * **四段式重复刹车**：同一个工具、同一份参数连着被叫了太多次时，模型会陷进
 * 「同一个失败重试 N 遍」的循环里；官方用四段递进的提醒把它拽出来，最后一段
 * 直接**接管**这一轮 —— 后面的工具调用全部被拒，只准它交一份文字结论。
 *
 * ## 四段
 *
 * | 连击次数 | 官方动作 | 本模块的行为 |
 * | --- | --- | --- |
 * | 1-2 | 静默 | 不提醒 |
 * | 3-4 | REMINDER_TEXT_1 | 追加一条上下文：先写一句「我期待这次调用给出什么新东西」 |
 * | 5-7 | makeReminderText2(n) | 追加一条上下文：三选一（证伪 / 缺输入 / 收尾） |
 * | 8-11 | REMINDER_TEXT_3 | 追加一条上下文：现在就用文字收尾 |
 * | 12 | HANDOFF_VETO_TEXT | 守卫**拦下**这一次调用，并锁死后续所有调用 |
 *
 * ## 线路判定是结构探测
 *
 * 读 provider 的方式照抄本包既有的做法（见
 * src/host/minimax-code/runtime-enhancements.ts 的 minimaxSessionRouteOf 与
 * src/host/cache-warmup/install.ts 的 cacheWarmupRouteOf）：会话请求头 →
 * agent 的模型选择面 → agent 选项 → agent 自身。不 import 任何宿主代次专属的
 * 类型，所以同一份代码在 0.1.2-alpha.5 到 0.2.2-rc.1 上都装得上。
 *
 * ## 接线面
 *
 * - ctx.tools.guard()：第 12 次连击时**拦下**调用，并锁死这一轮剩下的调用。
 * - tools/post-execute：三段提醒都走 additionalContexts。
 * - agent/pre-step / agent/disposed：新的一轮用户输入重置连击计数。
 *
 * 四条接缝都不碰工具声明面（tools:sdk 段与顶层工具 schema），Kimi Code 的
 * 前缀缓存不会因为这个模块重建一次。
 *
 * @module dsh-chatgpt-subscription/host/kimi-code/repeat-breaker
 */
import { type ExactRepeatExecutionObservation } from '../common/tool-runaway.ts';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** 重复刹车的提醒上下文。 */
        'kimi-repeat-breaker': {
            kind: 'kimi-repeat-breaker';
        } & {
            form?: 'notice';
            summary?: string;
        };
    }
}
/** Kimi profile 保留强停；其他受控线路只复用分级提醒。 */
export declare const KIMI_CODE_PROVIDER = "kimi-code";
/** 官方重复刹车的开关环境变量。 */
export declare const REPEAT_BREAKER_ENV = "KIMI_CODE_REPEAT_BREAKER";
/** 第一段提醒的起始连击次数（3-4）。 */
export declare const REPEAT_REMINDER_1_START = 3;
/** 第二段提醒的起始连击次数（5-7）。 */
export declare const REPEAT_REMINDER_2_START = 5;
/** 第三段提醒的起始连击次数（8-11）。 */
export declare const REPEAT_REMINDER_3_START = 8;
/** 强停的连击次数：第 12 次开始由守卫接管这一轮。 */
export declare const REPEAT_FORCE_STOP_STREAK = 12;
/** 第一段提醒文案。 */
export declare const REMINDER_TEXT_1: string;
/**
 * 造第二段提醒文案（连击 5-7 次时用）。
 *
 * @param repeatCount - 当前连击次数，原样写进文案。
 * @returns 提醒正文。
 */
export declare function makeReminderText2(repeatCount: number): string;
/** 第三段提醒文案（连击 8 次起，以及强停那一轮）。 */
export declare const REMINDER_TEXT_3: string;
/** 强停那一轮之后，守卫用来拒绝后续工具调用的文案。 */
export declare const HANDOFF_VETO_TEXT: string;
/**
 * 不计入连击的协调类工具。
 *
 * 这些工具**本来就会**被反复调用：报一次进展、更新一次待办、问一次用户。把它们
 * 算进连击等于让刹车对着正常的心跳乱响。
 */
export declare const REPEAT_BREAKER_EXEMPT_TOOLS: readonly string[];
/**
 * 判断一个工具是不是不计入连击的协调类工具。
 *
 * @param toolName - 工具名。
 * @returns 豁免时为 true。
 */
export declare function isRepeatBreakerExemptTool(toolName: string): boolean;
/** 读得到的环境变量视图。 */
export type KimiRepeatBreakerEnv = {
    readonly [key: string]: string | undefined;
};
/**
 * 读重复刹车当前是否启用。
 *
 * **默认开启**：刹车是保护，不是功能开关。只有环境变量明确写成
 * 0 / false / no / off（大小写不敏感）才关掉它。
 *
 * @param env - 环境变量视图；默认读 process.env。
 * @returns 启用时为 true。
 */
export declare function isKimiRepeatBreakerEnabled(env?: KimiRepeatBreakerEnv): boolean;
/** 一次工具调用所属的线路。 */
export interface KimiSessionRoute {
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
export declare function kimiSessionRouteOf(agent: unknown): KimiSessionRoute;
/**
 * 判断一次工具调用是不是 Kimi Code 这条线路上的。
 *
 * @param agent - 事件里的调用方 agent。
 * @returns 是 Kimi Code 时为 true。
 */
export declare function isKimiSession(agent: unknown): boolean;
/**
 * 递归把一个值重排成「键名有序」的形状。
 *
 * 数组**保持原序**：数组元素的顺序本身就是语义（[1, 2] 与 [2, 1] 不是同一件事），
 * 只有对象的键名顺序没有语义。
 *
 * @param value - 当前值。
 * @returns 重排后的值。
 */
/** 造一次工具调用的规范键；实现由所有线路共享。 */
export declare function canonicalKimiToolCallKey(toolName: string, args: unknown): string;
/** 一个会话在重复刹车里的状态。 */
export interface KimiRepeatBreakerState {
    /** 当前连击对应的规范键。 */
    consecutiveKey: string | null;
    /** 当前连击的次数。 */
    consecutiveCount: number;
    /** 这一轮是否已经被强停接管。 */
    handoffActive: boolean;
}
/** 重复刹车的状态机。 */
export interface KimiRepeatBreaker {
    /**
     * 执行前判定：这一次调用要不要被拦下。
     *
     * @param sessionId - 会话标识。
     * @param toolName - 工具名。
     * @param args - 工具参数。
     * @returns 拒绝理由（只有强停那一种）；不拦时是 undefined。
     */
    checkBeforeExecute(sessionId: string, toolName: string, args: unknown): string | undefined;
    /**
     * 执行后记账：算出这一连击要不要给模型追加提醒。
     *
     * @param sessionId - 会话标识。
     * @param toolName - 工具名。
     * @param args - 工具参数。
     * @param observation - 可选的本次执行可观察事实（用于同族错误与不变轮询判定）。
     * @returns 提醒正文；不提醒时是 undefined。
     */
    recordAfterExecute(sessionId: string, toolName: string, args: unknown, observation?: ExactRepeatExecutionObservation): string | undefined;
    /**
     * 重置一个会话的连击计数（新一轮用户输入时调用）。
     *
     * @param sessionId - 会话标识。
     */
    resetSession(sessionId: string): void;
}
export declare function createKimiRepeatBreaker(): KimiRepeatBreaker;
/** Other providers receive the graduated reminders, never Kimi's hard stop. */
export declare function createReminderOnlyRepeatBreaker(): KimiRepeatBreaker;
/** 本模块读得到的宿主上下文（结构化类型，不绑定具体 SDK 版本）。 */
export interface KimiRepeatBreakerContext {
    /** Cordis 的副作用登记。 */
    effect?<T>(execute: () => T, label?: string): unknown;
    /** Cordis 的事件总线。 */
    on?(event: string, listener: (...args: never[]) => unknown): () => void;
    /** 服务查找：**调用时**读可选服务。 */
    get?(name: string): unknown;
    /** 工具注册面（没走 get 时的兜底读法）。 */
    readonly tools?: unknown;
}
/** 安装选项。 */
export interface KimiRepeatBreakerOptions {
    /**
     * 当前是否启用。**每次执行都重读**，所以环境变量改完下一步就生效，不必重挂
     * 这一行，也不必重挂插件行。
     */
    readonly enabled?: () => boolean;
    /** Global live switch for every provider profile. */
    readonly globalEnabled?: () => boolean;
    /** Providers admitted by this install; default remains Kimi-only for compatibility. */
    readonly providers?: readonly string[];
}
/**
 * 装上 Kimi Code 的重复刹车。
 *
 * 四条接缝：ctx.tools.guard()（强停时拦下调用）、tools/post-execute（三段提醒）、
 * agent/pre-step（新一轮用户输入重置连击）、agent/disposed（会话拆除时清状态）。
 * 工具声明面一个字节都不改。
 *
 * @param ctx - 宿主插件上下文。
 * @param options - 安装选项。
 * @returns 卸载函数。
 */
export declare function installKimiRepeatBreaker(ctx: KimiRepeatBreakerContext, options?: KimiRepeatBreakerOptions): () => void;
//# sourceMappingURL=repeat-breaker.d.ts.map