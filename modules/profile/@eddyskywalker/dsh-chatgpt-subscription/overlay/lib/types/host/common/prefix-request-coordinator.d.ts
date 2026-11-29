/**
 * Bounded coordination for requests that share an upstream prefix cache.
 * A missing warm TTL still permits in-flight de-duplication, but never claims
 * that a completed request left the service warm.
 */
export interface PrefixRequestLease {
    readonly leader: boolean;
    release(): void;
    markWarm(): void;
}
export interface PrefixRequestCoordinatorOptions {
    readonly waitMs?: number;
    readonly maxGroups?: number;
    readonly now?: () => number;
}
export declare class PrefixRequestCoordinator {
    private readonly leaders;
    private readonly bursts;
    private readonly mainHeaders;
    private readonly warm;
    private readonly waitMs;
    private readonly maxGroups;
    private readonly now;
    constructor(options?: PrefixRequestCoordinatorOptions);
    /** Join or lead one cold prefix group. */
    acquire(groupKey: string | undefined, signal: AbortSignal, warmTtlMs?: number): Promise<PrefixRequestLease>;
    /** Serialize first-turn bursts on one account/model without a warm cache claim. */
    acquireBurst(key: string, signal: AbortSignal): Promise<PrefixRequestLease>;
    /** A main request owns the prefill slot until its response headers arrive. */
    registerMainSession(sessionId: string): PrefixRequestLease;
    /** An auxiliary title request waits briefly for the main request's headers. */
    waitForMainSession(sessionId: string, signal: AbortSignal): Promise<void>;
    isWarm(groupKey: string, ttlMs: number, at?: number): boolean;
    /** Release every waiter and clear all process-local evidence. */
    reset(): void;
    private open;
    /** Wait for a leader, the bounded budget, or caller cancellation; clean every listener. */
    private race;
}
/** Cheap structural gate for auxiliary calls; provider-specific legacy probes may extend it. */
export declare function isAuxiliaryRequest(options: {
    readonly purpose?: unknown;
}): boolean;
/** Coordinate one fetch through response headers, releasing on every outcome. */
export declare function fetchWithPrefixCoordination(fetchFn: typeof fetch, coordinator: PrefixRequestCoordinator, groupKey: string | undefined, warmTtlMs: number | undefined, input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response>;
//# sourceMappingURL=prefix-request-coordinator.d.ts.map