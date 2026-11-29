/**
 * Provider-owned prompt-cache semantics, separated from reusable mechanisms.
 *
 * A cache read counter is not proof that a deployment supports cache keys,
 * account affinity, or keepalive traffic. This registry is therefore the single
 * place where those assumptions become explicit. Missing evidence disables the
 * corresponding behaviour; a deployment override may enable it only when its
 * required facts are present too.
 */
export type PromptCacheMode = 'automatic' | 'explicit' | 'none';
export type PromptCacheScope = 'account' | 'shared' | 'unknown';
export type ColdStartMode = 'off' | 'in-flight' | 'warm';
export interface PromptCachePolicy {
    readonly mode: PromptCacheMode;
    readonly scope: PromptCacheScope;
    readonly ttlMs?: number;
    readonly staticPrefix: boolean;
    readonly coldStart: ColdStartMode;
    readonly stickyImages: boolean;
    readonly affinity: boolean;
    readonly waitWarmup: boolean;
    readonly hint: boolean;
}
export type PromptCacheOverride = Partial<Omit<PromptCachePolicy, 'ttlMs'>> & {
    ttlMs?: number;
};
export type PromptCacheOverrides = Readonly<Record<string, PromptCacheOverride>>;
/** Built-in facts already represented by a line's mapper, adapter, or official client. */
export declare const PROMPT_CACHE_POLICIES: Readonly<Record<string, PromptCachePolicy>>;
/** Validate one provider override without silently dropping unknown keys. */
export declare function parsePromptCacheOverride(provider: string, value: unknown): PromptCacheOverride;
/** Validate a whole config-owned map. Undefined means no overrides. */
export declare function parsePromptCacheOverrides(value: unknown): PromptCacheOverrides;
/** Resolve one line, applying an already-validated or config-shaped override. */
export declare function promptCachePolicyOf(provider: string, override?: PromptCacheOverride): PromptCachePolicy;
/** Resolve the built-in matrix plus optional deployment overrides. */
export declare function resolvePromptCachePolicies(overrides?: unknown): Readonly<Record<string, PromptCachePolicy>>;
/** A volatile config field or an ordinary value, matching the host's loader seam. */
export type PromptCacheConfigField<T> = T | {
    get(): T | undefined;
} | undefined;
export declare function readPromptCacheConfigField<T>(field: PromptCacheConfigField<T>): T | undefined;
//# sourceMappingURL=prompt-cache-policy.d.ts.map