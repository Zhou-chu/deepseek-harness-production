/**
 * Stable bootstrap-prefix ordering for providers that reuse content prefixes.
 * Dynamic mid-conversation updates stay at their original history position;
 * only the initial harness bootstrap run is normalised ahead of the user task.
 */
import type { GenerateOptions, Message } from './llm-compat.ts';
import { type PromptCacheOverride } from './prompt-cache-policy.ts';
/** Stability tier for an initial bootstrap reminder; null means dynamic/history-bound. */
export declare function classifyBootstrapUserMessage(message: Message): 1 | 2 | 3 | 4 | null;
/** Normalise the initial bootstrap run, including the post-compaction shape. */
export declare function orderStaticPrefixMessages(messages: readonly Message[]): Message[];
/** Apply the policy at an adapter boundary; disabled providers keep object identity. */
export declare function withStaticPrefixOrdering<T extends GenerateOptions>(provider: string, options: T, override?: PromptCacheOverride): T;
/** Provider-neutral identity for requests that may share one cold prefix. */
export declare function sharedPrefixGroupKey(provider: string, options: GenerateOptions, namespace: string, accountScope: string): string | undefined;
export interface SharedPrefixSnapshot {
    readonly systemPromptHash: string | null;
    readonly toolsHash: string | null;
    readonly cacheKey: string | null;
}
export type SharedPrefixDriftCause = 'first-request' | 'stable' | 'system-prompt' | 'tools' | 'cache-key' | 'cold-key';
/** Pure prefix-diff policy shared by provider-specific telemetry stores. */
export declare function classifyPrefixDrift(previous: SharedPrefixSnapshot | undefined, current: SharedPrefixSnapshot): SharedPrefixDriftCause;
//# sourceMappingURL=prefix-stability.d.ts.map