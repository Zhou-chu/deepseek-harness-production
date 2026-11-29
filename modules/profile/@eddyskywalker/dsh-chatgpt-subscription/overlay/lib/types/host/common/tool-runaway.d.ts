/**
 * Provider-neutral tool-call repetition primitives.
 *
 * The detector knows nothing about model wire formats. Providers supply reminder
 * text and may opt into a hard handoff threshold; coordination tools are exempt
 * because they are expected to recur while real work continues.
 */
/** Stable identity for one tool call, independent of object key order. */
export declare function canonicalToolCallKey(toolName: string, args: unknown): string;
export interface ExactRepeatObservation {
    readonly key: string;
    readonly count: number;
}
export interface ExactRepeatTracker {
    observe(toolName: string, args: unknown): ExactRepeatObservation;
    current(): ExactRepeatObservation | undefined;
    reset(): void;
}
/** One immediately-repeated action streak. A different action starts at one. */
export declare function createExactRepeatTracker(): ExactRepeatTracker;
/** Coordination calls that must not break or inflate an action streak. */
export declare const TOOL_RUNAWAY_EXEMPT_TOOLS: readonly string[];
export declare function isToolRunawayExemptTool(toolName: string): boolean;
export interface ToolRunawayGuardConfig {
    readonly toolRunawayGuard?: boolean | {
        get(): boolean | undefined;
    };
}
/** Read the live global switch; legacy Kimi-only installs without it stay on. */
export declare function resolveToolRunawayGuardEnabled(config?: ToolRunawayGuardConfig): boolean;
/** 失控守卫能识别的信号。 */
export type ToolRunawaySignalKind = 'exact_action_repeat' | 'same_error_family' | 'polling_repeat' | 'abab_action_cycle';
/** 一次工具执行的可观察事实。 */
export interface ToolRunawayObservation {
    /** 工具名。 */
    readonly toolName: string;
    /** 已解析的参数。 */
    readonly arguments?: unknown;
    /** 这次执行是否失败。 */
    readonly isError?: boolean;
    /** 工具自己报的结构化错误码。 */
    readonly errorCode?: string;
    /** 失败文本。 */
    readonly errorText?: string;
    /** 成功结果文本（轮询判定用）。 */
    readonly resultText?: string;
}
/** 一条要注入模型的提醒。 */
export interface ToolRunawayReminder {
    /** 信号种类。 */
    readonly kind: ToolRunawaySignalKind;
    /** 连击次数。 */
    readonly occurrences: number;
    /** 提醒正文。 */
    readonly text: string;
}
/** 守卫观察到的一次信号。 */
export interface ToolRunawaySignal {
    /** 信号种类。 */
    readonly kind: ToolRunawaySignalKind;
    /** 连击次数。 */
    readonly occurrences: number;
    /** 涉及的工具名。 */
    readonly toolName: string;
}
/** 工具级失控守卫。 */
export interface ToolRunawayGuard {
    /**
     * 观察一次工具执行。
     * @param observation - 这一次执行的可观察事实。
     * @returns 要注入的提醒（每轮至多一条），没有时为 undefined。
     */
    observe(observation: ToolRunawayObservation): ToolRunawayReminder | undefined;
    /** 清空连击计数与「本轮已提醒」标记（新的一轮用户输入 / agent 拆除时调用）。 */
    reset(): void;
    /** 到目前为止观察到的信号。 */
    readonly signals: readonly ToolRunawaySignal[];
}
/** 失控守卫选项。 */
export interface ToolRunawayGuardOptions {
    /** 连击多少次才提醒（默认 3）。 */
    readonly remindAfterOccurrences?: number;
}
/** 失控守卫的默认连击阈值：第三次重复/同族报错/不变轮询时给出提醒。 */
export declare const DEFAULT_REMIND_AFTER_OCCURRENCES = 3;
/** 轮询类工具名（后台任务的结果读取）。 */
export declare const POLLING_TOOL_NAMES: readonly string[];
/** 渲染「同一个动作立刻重复」提醒。 */
export declare function renderExactActionRepeatReminder(occurrences: number): string;
/** 渲染「同一族错误连续发生」提醒。 */
export declare function renderSameErrorFamilyReminder(occurrences: number): string;
/** 渲染「反复轮询同一个后台任务」提醒。 */
export declare function renderPollingRepeatReminder(occurrences: number): string;
/** 规范化错误文本，去掉会漂移的数字/id/时间戳，取它的「族」。 */
export declare function normalizeToolErrorFamily(text: string | undefined): string;
/** 判断一次工具执行结果是否失败。 */
export declare function isToolErrorResult(result: unknown): boolean;
/** 读一次工具执行结果里的结构化错误码。 */
export declare function toolErrorCodeOf(result: unknown): string | undefined;
/** 读一次工具执行结果里的全部文本块。 */
export declare function toolResultTextOf(result: unknown): string;
/** 读一次工具执行结果里的失败文本（无 `error.message` 且为错误结果时回退读取文本内容）。 */
export declare function toolErrorTextOf(result: unknown): string | undefined;
/** 从一次工具执行与结果中构造失控检测观察量。 */
export declare function observationFromToolExecution(toolName: string, args: unknown, result?: unknown): ToolRunawayObservation;
/**
 * 造一台单会话工具级失控守卫。
 *
 * 三种可提醒信号（顺序即提醒优先级）：
 * 1. `same_error_family` —— 同一个工具连续报同一族错误；
 * 2. `exact_action_repeat` —— 同一次动作（同名 + 同参数）立刻重复；
 * 3. `polling_repeat` —— 连续轮询同一个后台任务而输出没变。
 */
export declare function createToolRunawayGuard(options?: ToolRunawayGuardOptions): ToolRunawayGuard;
export interface ExactRepeatBreakerOptions {
    /** Reminder for a completed execution; undefined leaves the decision untouched. */
    readonly reminder: (count: number) => string | undefined;
    /** Optional execution veto once the same call reaches this count. */
    readonly forceStopAt?: number;
    /** Threshold for `same_error_family` and `polling_repeat` reminders; defaults to 3. */
    readonly errorAndPollingThreshold?: number;
    readonly handoffReminder?: string;
    readonly handoffVeto?: string;
    readonly exemptTools?: readonly string[];
    /** Bound on remembered sessions; least-recently-written is evicted first. */
    readonly maxSessions?: number;
}
export type ExactRepeatExecutionObservation = Omit<ToolRunawayObservation, 'toolName' | 'arguments'>;
export interface ExactRepeatBreaker {
    checkBeforeExecute(sessionId: string, toolName: string, args: unknown): string | undefined;
    recordAfterExecute(sessionId: string, toolName: string, args: unknown, observation?: ExactRepeatExecutionObservation): string | undefined;
    resetSession(sessionId: string): void;
}
/**
 * Exact-repeat + deterministic zero-progress (same error family / unchanged polling)
 * state machine shared by provider profiles. A missing forceStopAt gives reminders only;
 * no provider inherits Kimi's hard stop accidentally.
 */
export declare function createExactRepeatBreaker(options: ExactRepeatBreakerOptions): ExactRepeatBreaker;
//# sourceMappingURL=tool-runaway.d.ts.map