/**
 * Transport for the Cline gateway and its public catalogs. Transport only: no
 * pinning, retry, or failover policy lives here (see `adapter.ts`).
 *
 * - `POST {baseURL}/chat/completions` — the gateway
 * - `GET  {baseURL}/models` — the gateway's own catalog
 * - `GET  {baseURL}/users/me/plan/usage-limits` — the account's quota windows
 * - `GET  api.cline.bot/…/recommended-models` — official subscription list
 * - `GET  models.dev/api.json` — community registry, a metadata backstop
 * - `GET  ai-gateway.vercel.sh/v1/models` — the upstream's own catalog
 *
 * @module dsh-chatgpt-subscription/cline-pass-client
 */
import { type ClinePassCatalogScan, type ClinePassDiscoveredModel } from './types.ts';
export interface ClinePassHttpResult {
    status: number;
    ok: boolean;
    json: unknown;
    text: string;
}
/** Combine a caller signal with a timeout signal. */
export declare function withTimeout(signal: AbortSignal | undefined, timeoutMs: number | undefined): AbortSignal | undefined;
/** Strip a trailing slash so paths can be appended literally. */
export declare function trimBase(baseURL: string): string;
/** The gateway's own chat-completions endpoint for one base URL. */
export declare function chatURL(baseURL: string): string;
/** Send one JSON request and decode whatever comes back; never throws for HTTP errors. */
export declare function sendJSON(fetchFn: typeof fetch, url: string, { method, apiKey, body, signal, timeoutMs, headers, }?: {
    method?: string;
    apiKey?: string;
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    headers?: Record<string, string>;
}): Promise<ClinePassHttpResult>;
/** Send one chat completion, non-streaming. */
export declare function chatCompletion({ fetchFn, baseURL, apiKey, body, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    body: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<ClinePassHttpResult>;
/** Open a streaming chat completion and hand back the live response. */
export declare function openChatStream({ fetchFn, baseURL, apiKey, body, signal, headers, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    body: unknown;
    signal?: AbortSignal;
    headers?: Record<string, string>;
}): Promise<Response>;
/**
 * The gateway's own catalog: ids with whatever metadata the endpoint publishes.
 *
 * The metadata is the reason this is not an id list. A marketplace model that
 * exists only in this catalog has no other source, so an id-only answer left it
 * sized by the 128k default — an 8x under-estimate on a 1M model, which the
 * harness then fills with a matching completion reserve and compacts far too
 * early.
 */
export interface ClinePassGatewayCatalog {
    ids: string[];
    models: Record<string, ClinePassDiscoveredModel>;
}
/** List the gateway's own catalog; empty when the call fails. */
export declare function fetchGatewayCatalog({ fetchFn, baseURL, apiKey, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<ClinePassGatewayCatalog>;
/** One quota window as the gateway reports it. */
export interface ClinePassRawUsageLimit {
    type: string;
    percentUsed: number;
    resetsAt: string;
}
/**
 * Read the account's official quota consumption.
 *
 * The gateway answers with `{ success, data: { limits: [{ type, percentUsed,
 * resetsAt }] } }`, where `type` is `five_hour`, `weekly` or `monthly`. A refusal
 * is reported as data, never thrown: the card shows quota beside controls that
 * keep working without it.
 */
export declare function fetchUsageLimits({ fetchFn, baseURL, apiKey, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    baseURL: string;
    apiKey: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<{
    ok: boolean;
    limits: ClinePassRawUsageLimit[];
    error: string;
}>;
/**
 * Collect `cline-pass/*` ids and metadata from the official endpoints and the
 * community registry. Additive by design: a source that fails is skipped.
 */
export declare function fetchOfficialModels({ fetchFn, signal, timeoutMs, }: {
    fetchFn: typeof fetch;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<ClinePassCatalogScan>;
//# sourceMappingURL=client.d.ts.map