import { type PromptCacheOverride } from '../common/prompt-cache-policy.ts';
/** When an idle parent reaches its cache decision point (five minutes before TTL). */
export declare const CACHE_WAIT_DECISION_MS: number;
/** Minimum prompt tokens required before a wait warmup is sent (0 = any active context). */
export declare const DEFAULT_MIN_WARMUP_TOKENS = 0;
/** Environment override for wait-time cache keepalive warmup. */
export declare const CACHE_WAIT_WARMUP_ENV = "DSH_KIMI_CODE_CACHE_WAIT_WARMUP";
/** Settings description for the progress-updates / Kimi cache-wait switch. */
export declare const CACHE_WAIT_WARMUP_SETTING_DESCRIPTION = "\u7B49\u5F85\u5B50\u4EE3\u7406\u5B8C\u6210\u671F\u95F4\u6309\u7EBF\u8DEF\u7F13\u5B58 TTL \u8F7B\u91CF\u7EED\u70ED\uFF1B\u9ED8\u8BA4\u7528\u4E8E Kimi\uFF0820/25 \u5206\u949F\uFF09\uFF0C\u5176\u4ED6\u7EBF\u8DEF\u9700\u660E\u786E TTL \u5E76\u5728 promptCacheOverrides \u4E2D\u663E\u5F0F\u542F\u7528\u3002";
export interface CacheWaitSession {
    readonly id: string;
    requestHeader?(): {
        readonly config?: {
            readonly provider?: unknown;
        } | undefined;
    } | undefined;
}
export interface CacheWaitEvent {
    readonly type?: unknown;
    readonly data?: unknown;
}
export interface CacheWaitAgent {
    readonly id?: unknown;
    steer?(message: unknown): void;
}
export interface CacheWaitActivity {
    readonly lastActiveAt?: number;
    readonly totalTokens?: number;
}
export interface CacheWaitTimer {
    set(callback: () => void, delayMs: number): unknown;
    clear(handle: unknown): void;
}
export interface CacheWaitAgents {
    get(id: unknown): CacheWaitAgent | undefined;
}
export interface CacheWaitLogger {
    info?(message: string): void;
    warn(message: string): void;
}
export interface CacheWaitOptions {
    /** Whether wait-time cache warmup is enabled (boolean or live getter). Enabled by default. */
    readonly warmup?: boolean | (() => boolean);
    readonly now?: () => number;
    readonly timer?: CacheWaitTimer;
    readonly agents?: CacheWaitAgents;
    readonly activity?: (sessionId: string, provider?: string) => CacheWaitActivity | undefined;
    readonly kimiSession?: (session: CacheWaitSession) => boolean;
    /** Deployment policy overrides; unknown providers remain inert. */
    readonly overrides?: Readonly<Record<string, PromptCacheOverride>>;
    readonly logger?: CacheWaitLogger;
    readonly decisionMs?: number;
    readonly ttlMs?: number;
    readonly minWarmupTokens?: number;
}
export interface CacheWaitEvaluation {
    readonly waiting: boolean;
    readonly hasChildren: boolean;
    readonly now: number;
    readonly lastActiveAt?: number;
    readonly totalTokens?: number;
    readonly warmupEnabled: boolean;
    readonly warmupFailed?: boolean;
    readonly decisionMs?: number;
    readonly ttlMs?: number;
    readonly minWarmupTokens?: number;
}
export type CacheWaitAction = {
    readonly kind: 'none';
} | {
    readonly kind: 'cold';
} | {
    readonly kind: 'warmup';
} | {
    readonly kind: 'schedule';
    readonly delayMs: number;
};
/** Pure cache-wait policy; no child deadline or forced progress is involved. */
export declare function evaluateCacheWait(input: CacheWaitEvaluation): CacheWaitAction;
/** The keepalive warmup message, built through the generation-safe harness factory. */
export declare function createCacheWaitWarmupMessage(): unknown;
/**
 * Resolve whether wait-time cache warmup is enabled from config and environment.
 *
 * Enabled by default (`true`). An explicit environment variable (`0`/`false`/`no`/`off`
 * or `1`/`true`/`yes`/`on`) overrides when set; otherwise the live `cacheWaitWarmup`
 * setting (default `true`) governs.
 */
export declare function resolveCacheWaitWarmupEnabled(config?: {
    cacheWaitWarmup?: {
        get(): boolean | undefined;
    } | boolean;
}, env?: Record<string, string | undefined>): boolean;
/** Whether wait-time warmup is enabled from environment overrides (default true). */
export declare function cacheWaitWarmupEnabled(env?: Record<string, string | undefined>): boolean;
export interface CacheWaitSnapshot {
    readonly waiting: boolean;
    readonly childCount: number;
    readonly handled: boolean;
    readonly warmupUsed: boolean;
    readonly warmupCount: number;
    readonly scheduled: boolean;
    readonly lastDecision?: 'cold' | 'warmup';
}
/** Host-side cache-wait state machine. It never sends anything to a child. */
export declare class KimiCacheWaitController {
    private readonly options;
    private readonly states;
    private readonly parentByChild;
    private readonly providerBySession;
    private readonly now;
    private readonly timer;
    private readonly agents?;
    private readonly activity;
    private readonly kimiSession?;
    private readonly warmup;
    private readonly logger?;
    private readonly decisionMs;
    private readonly minWarmupTokens;
    private disposed;
    constructor(options?: CacheWaitOptions);
    /** Observe one durable Session event. */
    observe(session: CacheWaitSession, event: CacheWaitEvent): void;
    /** Forget a settled child run (completed, error, aborted, refusal, max-tokens). */
    settleChild(info: {
        readonly id?: unknown;
    } | undefined): void;
    /** Forget a disposed Agent and any parent/child links it owned. */
    disposeAgent(agent: CacheWaitAgent): void;
    /** Test/diagnostic view; no mutable state escapes. */
    snapshot(sessionId: string): CacheWaitSnapshot;
    dispose(): void;
    private stateFor;
    private dropState;
    private removeChild;
    private clearTimer;
    private providerForSession;
    private isWarmupEnabled;
    private reconcile;
}
export interface KimiCacheWaitContext {
    on?(event: string, listener: (first: any, second?: any) => void): unknown;
    get?(name: string): unknown;
    readonly agents?: CacheWaitAgents;
    readonly logger?: CacheWaitLogger;
}
/** Install the host listener. Older hosts without the event bus remain inert. */
export declare function installKimiCacheWait(ctx: KimiCacheWaitContext, options?: CacheWaitOptions): (() => void) | undefined;
//# sourceMappingURL=cache-wait.d.ts.map