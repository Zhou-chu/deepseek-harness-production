/**
 * Merge the shipped catalog, the live scan and the user's per-model override into
 * the descriptor the harness validates.
 *
 * Context window and output cap are provider facts, not preferences: the harness
 * sizes its prompt budget against `context.contextWindow`, so an understated
 * window silently truncates history.
 *
 * @module dsh-chatgpt-subscription/cline-pass-catalog
 */
import { type ClinePassDiscoveredModel, type ClinePassModelInfo } from './types.ts';
import type { ClinePassCatalogModel } from './token-store.ts';
/**
 * The output budget to advertise for one model.
 *
 * `defaultMaxTokens` is what a request asks for, not what the model can emit, and
 * the harness spends it twice: it fills a request's `max_tokens` from it and
 * reserves the same number as completion room before deciding to compact. So the
 * published output ceiling clamps the configured budget rather than becoming it,
 * and a budget is never taken past half the window.
 */
export declare function resolveOutputBudget(budget: number | undefined, ceiling: number | undefined, contextWindow: number): number | undefined;
/**
 * Resolve the metadata one model is advertised with.
 *
 * Precedence per field: the user's override, then the shipped table, then what
 * the last official scan published, then the entry the last gateway catalog sync
 * stored, then the route-wide fallback.
 *
 * The live scan sits below the shipped table because the shipped entry is
 * curated: a community catalog reports extra modalities and underscore-free
 * spellings the seam or the provider's label does not want. It exists to cover
 * what the table cannot know — a model published after this release.
 */
export declare function resolveModelInfo(model: string, options: {
    /** Display name for the bare id. */
    displayName: string;
    /** Entries persisted by the last catalog sync. */
    synced: readonly ClinePassCatalogModel[];
    /** What the last official scan published for this id. */
    discovered?: ClinePassDiscoveredModel;
    /** Stored context-window override. */
    contextWindowOverride?: number;
    /** Route-wide fallback window. */
    defaultContextWindow?: number;
    /** Route-wide output budget. */
    defaultMaxTokens?: number;
}): ClinePassModelInfo;
//# sourceMappingURL=catalog.d.ts.map