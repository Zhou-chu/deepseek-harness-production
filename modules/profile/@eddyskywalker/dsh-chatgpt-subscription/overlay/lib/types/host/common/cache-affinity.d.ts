/** Provider-neutral warm-account preference with a quota safety floor. */
export interface AffinityQuotaWindow {
    readonly usedFraction?: number;
    readonly usedPercent?: number | null;
}
export interface AffinityQuota {
    readonly windows: readonly AffinityQuotaWindow[];
}
export declare const DEFAULT_AFFINITY_QUOTA_FLOOR_SHARE = 0.2;
/** Tightest measured window; unknown remains null rather than pretending full/empty. */
export declare function remainingQuotaShare(quota: AffinityQuota | null | undefined): number | null;
export interface AffinityCandidate {
    readonly id: string;
    readonly warm: boolean;
}
export interface AffinityOrderInput {
    readonly candidates: readonly AffinityCandidate[];
    readonly remainingShareById?: Readonly<Record<string, number | null | undefined>>;
    readonly floorShare?: number;
}
/** Warm and sufficiently-funded accounts first; no preference is an empty list. */
export declare function orderAffinityCandidates(input: AffinityOrderInput): string[];
//# sourceMappingURL=cache-affinity.d.ts.map