import type { CodexOutputVerbosity, CodexReasoningSummary, LineProxyConfigDto, LineProxiesDto, LineProxyProviderId, ProxyMode, SearchProviderPreference, SubagentAllowParentForkByMainModelDto, SubagentModelRouteDto, SubagentModelsByMainModelDto, SubscriptionPreferencesDto } from './contracts.ts';
export { LINE_PROXY_PROVIDER_IDS } from './contracts.ts';
export type { LineProxiesDto, LineProxyConfigDto, LineProxyProviderId } from './contracts.ts';
export declare const PREFERENCES_NAMESPACE = "dsh-chatgpt-subscription";
export declare const DEFAULT_PREFERENCES: Omit<SubscriptionPreferencesDto, 'writable'>;
export declare const SEARCH_PROVIDER_DSH: SearchProviderPreference;
export declare const SEARCH_PROVIDER_CODEX: SearchProviderPreference;
export declare function isSearchProviderPreference(value: unknown): value is SearchProviderPreference;
export declare function isCodexOutputVerbosity(value: unknown): value is CodexOutputVerbosity;
export declare function isCodexReasoningSummary(value: unknown): value is CodexReasoningSummary;
export declare function isProxyMode(value: unknown): value is ProxyMode;
/** The shipped per-line proxy: system proxy, exactly like the old shared setting. */
export declare const DEFAULT_LINE_PROXY: LineProxyConfigDto;
/**
 * One custom proxy URL in the shape the transport accepts.
 *
 * Mirrors the shared preference store's own normalization: a bare `host:port`
 * gains `http://`, and a blank URL is `null` (which makes a `custom` line fall
 * back to a direct connection, the same reading the global setting had).
 * @param value - Raw URL from a card or a stored document.
 * @returns the normalized URL, or null when there is none.
 */
export declare function normalizeLineProxyUrl(value: unknown): string | null;
/**
 * Normalize one line's proxy entry.
 * @param value - Candidate entry from a card or a stored document.
 * @returns the normalized entry, or null when the value is not a usable one.
 */
export declare function normalizeLineProxyConfig(value: unknown): LineProxyConfigDto | null;
/**
 * Merge a per-line proxy patch into the stored map.
 *
 * A merge, not a replace: saving one card must not rewrite the other twelve,
 * and `null` is how one line returns to the shipped `auto` default. Unknown
 * provider ids are refused rather than stored, because a typo would otherwise
 * look like a saved setting that never takes effect.
 * @param current - Map already stored in the preferences document.
 * @param patch - Incoming patch from a settings card or a route body.
 * @returns the merged map, or null when any key or value is malformed.
 */
export declare function mergeLineProxies(current: LineProxiesDto | undefined, patch: unknown): LineProxiesDto | null;
/**
 * Whether one id names a provider line a proxy can be stored for.
 * @param value - Candidate provider id.
 * @returns whether the id is in {@link LINE_PROXY_PROVIDER_IDS}.
 */
export declare function isLineProxyProviderId(value: unknown): value is LineProxyProviderId;
/**
 * Canonical form of one `NO_PROXY`-style bypass list.
 *
 * Entries may be separated by commas or whitespace, because a list pasted from
 * a README or a shell export is usually one or the other. Each entry is trimmed
 * and the list is deduplicated case-insensitively on first spelling and order:
 * the card shows the user's own arrangement back to them, while a host named
 * twice can never produce two matcher entries.
 * @param value - Raw list from the card, the environment, or a document.
 * @returns the canonical comma-separated list; an empty string when none.
 */
export declare function normalizeNoProxyList(value: string): string;
/**
 * Whether one value is a complete `{ provider, model }` route.
 *
 * Both halves are trimmed and must be non-empty: a route with a blank provider
 * names no adapter, and a blank model names no model, so neither can ever be
 * authorized. Stored documents are untrusted JSON, which is why this narrows
 * rather than asserts.
 * @param value - Candidate route.
 * @returns whether the value is a usable route.
 */
export declare function isSubagentModelRoute(value: unknown): value is SubagentModelRouteDto;
/**
 * Normalize one route list, deduplicating it without reordering.
 *
 * Order is preserved because it is the order the settings card shows and the
 * order `list_subagent_models` prints: a set would silently reshuffle the list
 * a user arranged.
 * @param value - Candidate route list from stored JSON.
 * @returns the trimmed, deduplicated routes, or null when the value is not an
 *   array of well-formed routes.
 */
export declare function normalizeSubagentModelRoutes(value: unknown): SubagentModelRouteDto[] | null;
/**
 * Whether one key names a main agent route as `provider/model`.
 *
 * The split is at the FIRST slash, so a model id that legally contains a slash
 * (`command-code` + `deepseek/deepseek-v4.1-flash`) still round-trips: the
 * provider half ends at the first separator and the model half keeps the rest.
 * @param key - Candidate map key.
 * @returns whether the key carries a non-empty provider and a non-empty model.
 */
export declare function isValidMainModelKey(key: string): boolean;
/**
 * Merge one `subagentModelsByMainModel` patch into the stored map.
 *
 * A merge rather than a replace, so the card can clear or set one main model
 * without resending every other entry — and `null` (or `[]`) is how one entry
 * is cleared, since a stored map has no other way to say "no override".
 * @param current - Map already stored in the preferences document.
 * @param patch - Incoming patch from a settings card or a route body.
 * @returns the merged map, or null when any key or value is malformed.
 */
export declare function mergeSubagentModelsByMainModel(current: SubagentModelsByMainModelDto | undefined, patch: unknown): SubagentModelsByMainModelDto | null;
/**
 * Read one main model's routes out of a stored map.
 * @param byMainModel - Stored map, when the document carries one.
 * @param provider - Main agent provider id.
 * @param model - Main agent model id.
 * @returns that main model's authorized routes, or undefined when it has none.
 */
export declare function subagentModelsForMainModel(byMainModel: SubagentModelsByMainModelDto | undefined, provider: string | undefined, model: string | undefined): SubagentModelRouteDto[] | undefined;
/**
 * Merge one `subagentAllowParentForkByMainModel` patch into the stored map.
 *
 * `null` clears one key so that main model falls back to
 * `subagentDefaultAllowParentFork`; a boolean sets an explicit per-main-model
 * override (`true` OR `false`, since overriding a `true` global default back to
 * `false` for one main model is legitimate).
 * @param current - Map already stored in the preferences document.
 * @param patch - Incoming patch from a settings card or a route body.
 * @returns the merged map, or null when any key or value is malformed.
 */
export declare function mergeSubagentAllowParentForkByMainModel(current: SubagentAllowParentForkByMainModelDto | undefined, patch: unknown): SubagentAllowParentForkByMainModelDto | null;
/**
 * Resolve whether `subagent_fork` may inherit the parent route for a main model.
 * @param byMainModel - Per-main-model boolean overrides, when configured.
 * @param defaultAllow - Fallback boolean when the main model has no override.
 * @param provider - Main agent provider id.
 * @param model - Main agent model id.
 * @returns whether same-route parent fork is authorized.
 */
export declare function subagentAllowParentForkForMainModel(byMainModel: Readonly<Record<string, boolean>> | undefined, defaultAllow: boolean | undefined, provider: string | undefined, model: string | undefined): boolean;
/** Re-exported so the host parsers share one definition with the DTO. */
export { isCompactionRouteTarget } from './compaction-route.ts';
//# sourceMappingURL=preferences.d.ts.map