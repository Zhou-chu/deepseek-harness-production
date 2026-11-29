/** Pure cache-expiry notice policy; no provider state or I/O. */
export interface CacheHintInput {
    readonly now: number;
    readonly lastActiveAt?: number;
    readonly totalTokens?: number;
    readonly ttlMs?: number;
    readonly minTokensToHint?: number;
}
export type CacheHintDecision = {
    readonly kind: 'skip';
} | {
    readonly kind: 'hint';
    readonly idleMs: number;
    readonly totalTokens: number;
};
/** Missing data always skips; a provider must supply its own measured TTL. */
export declare function evaluateCacheHint(input: CacheHintInput): CacheHintDecision;
//# sourceMappingURL=cache-hint.d.ts.map