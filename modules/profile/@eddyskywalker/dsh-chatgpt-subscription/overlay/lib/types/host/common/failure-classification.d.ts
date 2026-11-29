/** Shared retry/rotation decision shape; provider wording stays provider-owned. */
export interface ProviderFailureClassification {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
    /** Whether another account may serve the same request. */
    readonly accountScoped: boolean;
    /** A shared upstream condition must not cool or rotate an account. */
    readonly upstreamOverload?: boolean;
}
/** Clamp a measured reset delay without parking an account forever or reopening at once. */
export declare function cooldownFromReset(input: {
    readonly resetAtMs?: number | null;
    readonly now?: number;
    readonly fallbackMs: number;
    readonly minimumMs?: number;
    readonly maximumMs?: number;
}): number;
/** Nested refresh loops must not multiply the outer request retry budget. */
export declare const SINGLE_REFRESH_ATTEMPT = 1;
//# sourceMappingURL=failure-classification.d.ts.map