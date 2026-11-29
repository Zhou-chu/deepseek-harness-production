/**
 * Runtime observation state: the last catalog scan, quota reading, response
 * routing facts and request history. Everything here is derived and in-memory.
 * Configuration lives in the settings file instead (see `token-store.ts`).
 *
 * @module dsh-chatgpt-subscription/cline-pass-store
 */
import type { ClinePipeline } from './protocol.ts';
import type { ClinePassHistoryRowDto, ClinePassUsageDto } from '../../shared/cline-pass-contracts.ts';
/** Observed metadata for one model, unrelated to client-side routing control. */
export interface ClinePassModelObservation {
    ok?: boolean;
    pipeline?: ClinePipeline | null;
    canonicalSlug?: string | null;
    lastProvider?: string | null;
    /** The last answer's first-party DeepSeek fingerprint, when it carried one. */
    lastFingerprint?: string | null;
    lastMs?: number;
    lastError?: string;
}
/** One recorded model call. */
export interface ClinePassHistoryEntry extends Omit<ClinePassHistoryRowDto, 'usageReported' | 'usage'> {
    /** Null means the gateway sent no usage frame, which is not a zero-cost call. */
    usage?: {
        inputTokens?: number;
        outputTokens?: number;
        cacheReadTokens?: number;
        reasoningTokens?: number;
    } | null;
    code?: string;
}
/** What a caller supplies when recording a call; the store stamps the time. */
export type ClinePassHistoryInput = Pick<ClinePassHistoryEntry, 'model'> & Partial<Omit<ClinePassHistoryEntry, 'model' | 'ts'>>;
/** The last cached catalog scan. */
export interface ClinePassCatalogState {
    ids: string[];
    sources: string[];
    models: Record<string, unknown>;
    fetchedAt: number;
}
/** Create the observation store. */
export declare function createClinePassStore({ historyLimit }?: {
    historyLimit?: number;
}): {
    /** Observed metadata for one model (never undefined). */
    metaOf(model: string): ClinePassModelObservation;
    /** Every model with observed metadata. */
    allMeta(): Array<ClinePassModelObservation & {
        id: string;
    }>;
    /** Merge one response observation into a model's metadata. */
    learn(model: string, patch: Partial<ClinePassModelObservation>): ClinePassModelObservation;
    /** Append one request-history row (newest first, bounded). */
    record(entry: ClinePassHistoryInput): void;
    /** Adopt a changed retention budget from the settings file. */
    setHistoryLimit(next: number): void;
    /** Read request history, newest first. */
    readHistory(limitParam?: number, model?: string): ClinePassHistoryEntry[];
    /** Total rows retained, before any filter. */
    historySize(): number;
    /** Monotonic change counter, including replacements at the retention cap. */
    historyRevision(): number;
    /** The last cached official-catalog scan. */
    catalog(): ClinePassCatalogState;
    /** Replace the cached official-catalog scan. */
    setCatalog(next: Omit<ClinePassCatalogState, "fetchedAt"> & {
        fetchedAt?: number;
    }): ClinePassCatalogState;
    /** The last quota reading (never undefined). */
    usage(): ClinePassUsageDto;
    /** Replace the cached quota reading. */
    setUsage(next: Pick<ClinePassUsageDto, "accounts">): ClinePassUsageDto;
};
export type ClinePassStore = ReturnType<typeof createClinePassStore>;
//# sourceMappingURL=store.d.ts.map