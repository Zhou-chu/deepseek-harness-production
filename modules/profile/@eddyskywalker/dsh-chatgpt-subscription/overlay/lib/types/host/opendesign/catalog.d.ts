/**
 * Merge the shipped table, the last gateway listing and the user's per-model
 * override into the descriptor the harness validates.
 *
 * Context window and output cap are provider facts, not preferences: the harness
 * sizes its prompt budget against `context.contextWindow`, so an understated
 * window silently truncates history. This line ships no per-model windows (the
 * gateway publishes none to an API key), so the window is the line default until
 * a live listing or a user override states one.
 *
 * @module dsh-chatgpt-subscription/opendesign-catalog
 */
import { type OpenDesignModelInfo } from './types.ts';
import type { OpenDesignCatalogModel } from './token-store.ts';
/**
 * The output budget to advertise for one model.
 *
 * `defaultMaxTokens` is what a request asks for, not what the model can emit,
 * and the harness spends it twice: it fills a request's `max_tokens` from it
 * and reserves the same number as completion room before deciding to compact.
 * So a published ceiling clamps the configured budget rather than becoming it,
 * and a budget is never taken past half the window.
 */
export declare function resolveOutputBudget(budget: number | undefined, ceiling: number | undefined, contextWindow: number): number | undefined;
/**
 * Whether the subscription is known to serve one model.
 *
 * `servedModelIds === null` is "nobody has ever measured this plan": the absence
 * of a fact is not a denial, so nothing is hidden on its strength and the shipped
 * table stands in exactly as it did before this fact existed. An array is a
 * measurement taken from a successful scan, and an id outside it is a model this
 * plan does not serve — it stays in the editor as a described model, it just stops
 * being advertised.
 *
 * The user's own override lives one layer up (`forceVisibleModels`): this function
 * answers what the plan said, never what the user decided.
 */
export declare function isModelServed(model: string, servedModelIds: readonly string[] | null): boolean;
/**
 * Resolve the metadata one model is advertised with.
 *
 * Precedence per field: the user's override, then the last gateway listing,
 * then the shipped table, then the route-wide fallback. The listing sits above
 * the shipped table for the fields the table cannot carry (window, modalities):
 * the table's windows do not exist to be beaten, and its names/prices are
 * curated, so a listing that states no name keeps the table's.
 */
export declare function resolveModelInfo(model: string, options: {
    /** Entries persisted by the last catalog sync. */
    synced: readonly OpenDesignCatalogModel[];
    /** Stored context-window override. */
    contextWindowOverride?: number;
    /** Route-wide fallback window. */
    defaultContextWindow?: number;
    /** Route-wide output budget. */
    defaultMaxTokens?: number;
}): OpenDesignModelInfo;
//# sourceMappingURL=catalog.d.ts.map