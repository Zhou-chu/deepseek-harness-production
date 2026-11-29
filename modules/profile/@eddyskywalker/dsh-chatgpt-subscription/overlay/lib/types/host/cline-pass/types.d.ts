/**
 * Static facts about the Cline Pass subscription and its gateway.
 *
 * The upstream is an OpenAI-compatible `chat/completions` endpoint
 * (`https://api.cline.bot/api/v1`). Routing is always decided by that gateway;
 * this plugin does not send client-side provider selection fields.
 *
 * The model table below is transcribed from the Cline Pass subscription list and
 * the public `models.dev` catalog. It is a fallback, not a ceiling: a model the
 * live catalog scan discovers is described by what that scan published, and a
 * model this release has never heard of is adopted with conservative metadata
 * rather than hidden.
 */
export declare const PROVIDER_ID = "cline-pass";
export declare const PROVIDER_NAME = "Cline Pass";
/** Default gateway. Overridable per deployment and per account. */
export declare const DEFAULT_BASE_URL = "https://api.cline.bot/api/v1";
/** Public endpoint that lists subscription models without auth. */
export declare const RECOMMENDED_MODELS_URL = "https://api.cline.bot/api/v1/ai/cline/recommended-models";
/** The upstream gateway's own catalog: the only source naming reasoning levels. */
export declare const VERCEL_MODELS_URL = "https://ai-gateway.vercel.sh/v1/models";
/** The community model registry, a metadata backstop. */
export declare const MODELS_DEV_URL = "https://models.dev/api.json";
/** Authenticated sub-paths on the gateway. */
export declare const USAGE_LIMITS_PATH = "/users/me/plan/usage-limits";
export declare const PROFILE_PATH = "/users/me";
export declare const USAGE_PAGE_SIZE = 200;
export declare const USAGE_MAX_PAGES = 12;
/** Conservative context capacity for a model no catalog describes. */
export declare const DEFAULT_CONTEXT_WINDOW = 128000;
/** Per-request output budget when the caller states none. */
export declare const DEFAULT_MAX_TOKENS = 64000;
/** Streams one account may keep open at once; `0` lifts the cap. */
export declare const DEFAULT_MAX_CONCURRENT_REQUESTS = 16;
/** Idle budget for one Cline Pass stream, overridable per account. */
export declare const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 120000;
/** Request-history rows retained in memory. */
export declare const DEFAULT_HISTORY_LIMIT = 100;
/** How long one account-level refusal keeps an account out of the pool. */
export declare const POOL_COOLDOWN_MS: number;
export declare const AUTH_COOLDOWN_MS: number;
/** Reasoning levels the gateway accepts for every reasoning-capable model. */
export declare const REASONING_EFFORTS: readonly [{
    readonly id: "none";
    readonly name: "None";
    readonly description: "No extra thinking; fastest and cheapest.";
}, {
    readonly id: "minimal";
    readonly name: "Minimal";
    readonly description: "A bare minimum of reasoning.";
}, {
    readonly id: "low";
    readonly name: "Low";
    readonly description: "Prefer for routine or latency-sensitive work.";
}, {
    readonly id: "medium";
    readonly name: "Medium";
    readonly description: "A balanced amount of reasoning.";
}, {
    readonly id: "high";
    readonly name: "High";
    readonly description: "More thorough reasoning for multi-step work.";
}, {
    readonly id: "xhigh";
    readonly name: "Extra high";
    readonly description: "For difficult work that rewards more thinking.";
}, {
    readonly id: "max";
    readonly name: "Max";
    readonly description: "Reserve for the hardest quality-first tasks.";
}];
export type ClinePassReasoningEffort = typeof REASONING_EFFORTS[number]['id'];
/** One published model entry. */
export interface ClinePassModelMeta {
    name: string;
    contextWindow: number;
    maxTokens: number;
    reasoning: boolean;
    /** Levels this model offers; absent keeps the whole vocabulary. */
    efforts?: readonly string[];
    input: readonly string[];
}
/** Published metadata for the shipped Cline Pass models. */
export declare const MODEL_CATALOG: Readonly<Record<string, ClinePassModelMeta>>;
/** Subscriptions models current at release time; refreshed on demand. */
export declare const DEFAULT_MODELS: readonly string[];
/** Published entry for one model id, if the shipped table knows it. */
export declare function catalogEntry(model: string): ClinePassModelMeta | undefined;
/** One model as the live catalog describes it, after merging all known metadata. */
export interface ClinePassModelInfo {
    id: string;
    displayName: string;
    contextWindow: number;
    maxTokens: number;
    reasoning: boolean;
    efforts: readonly string[];
    input: readonly string[];
}
/** Connection facts one request is built from. */
export interface ClinePassConnection {
    baseURL: string;
    displayName: string;
    models: ClinePassModelInfo[];
    defaultContextWindow: number;
    maxTokens: number;
    streamIdleTimeoutMs: number;
    maxConcurrentRequests: number;
}
/** One model's metadata as the last official scan published it. */
export interface ClinePassDiscoveredModel {
    name?: string;
    contextWindow?: number;
    maxTokens?: number;
    /** The seam vocabulary spelling (`models.dev`). */
    input?: string[];
    /** The upstream gateway's spelling. */
    inputModalities?: string[];
    reasoning?: boolean;
    efforts?: string[];
}
/** The whole official scan: ids, per-model metadata, and the sources that answered. */
export interface ClinePassCatalogScan {
    models: string[];
    catalog: Record<string, ClinePassDiscoveredModel>;
    sources: string[];
}
//# sourceMappingURL=types.d.ts.map