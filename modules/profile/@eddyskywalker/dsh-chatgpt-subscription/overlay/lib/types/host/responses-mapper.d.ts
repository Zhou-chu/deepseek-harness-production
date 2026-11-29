import type { AttachmentStore } from '@deepseek-ai/dsh-attachment';
import type { GenerateOptions } from './common/llm-compat.ts';
import type { CodexOutputVerbosity, CodexReasoningSummary } from '../shared/contracts.ts';
/**
 * The Responses request body, in the field order the official client sends.
 *
 * The order is not cosmetic: the official client keeps the routing fields
 * first because a gateway may inspect the body incrementally before a
 * multi-megabyte `input` arrives, so `model` and `stream` have to be readable
 * without reading the whole document.
 */
export interface ResponsesPayload extends Record<string, unknown> {
    model: string;
    stream: true;
    service_tier?: string;
    input: Array<Record<string, unknown>>;
    /** Tool declarations; absent on a Lite request, which carries them in `input`. */
    tools?: Array<Record<string, unknown>>;
    tool_choice?: string;
    parallel_tool_calls?: boolean;
    reasoning?: Record<string, unknown>;
    store: false;
    include?: string[];
    /** Stable per-conversation cache key; lets the backend reuse prompt prefix. */
    prompt_cache_key?: string;
    text?: {
        verbosity: CodexOutputVerbosity;
    };
}
/**
 * Wire options for one request.
 */
export interface ResponsesWireOptions {
    /**
     * Whether the model speaks the Responses Lite protocol.
     *
     * Optional on purpose: without it the model's own catalog decides, and a
     * model no catalog states a protocol for is not Lite - the Lite body is a
     * different request, not a different spelling of this one. A caller that
     * knows more than the shipped table (the live listing, say) states it here.
     */
    useResponsesLite?: boolean;
    /**
     * Stable per-conversation identity the official client derives its item ids
     * from.
     *
     * The official client namespaces its item ids by the conversation thread, so
     * the same instructions carry the same id inside one conversation and a
     * different one in another. Without a namespace the id is still stable, but
     * it is stable across conversations too.
     */
    idNamespace?: string;
}
export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
export interface LocalRawImageOptions {
    baseUrl?: string;
    fetchFn?: FetchLike;
}
/**
 * Base64 image payload one Codex request may carry.
 *
 * THIS ROUTE HAD NO BOUND AT ALL, which is what made a long session fail
 * intermittently (issue #50). Every turn re-inlines every image still in
 * history, so the request body grew with the number of images ever read and
 * nothing ever trimmed it. Past roughly 4 MB the transport itself gives up: the
 * report's field logs show 18/18 successes in the 3–4 MB band and 3/10 in the
 * 4–5 MB band, and a synthetic probe against the subscription endpoint returned
 * `NGHTTP2_ENHANCE_YOUR_CALM` / `NGHTTP2_INTERNAL_ERROR` on every ≥4 MB body
 * while ≤3 MB always passed.
 *
 * The NUMBER is this route's own, derived from those measurements rather than
 * borrowed. Kimi's 1.5 MB figure is sized for Kimi's 2 MB request limit and
 * would silently drop images this endpoint accepts; MiniMax's 16 MB is sized
 * for a 64 MB body ceiling this route does not have. 2 MiB of image data keeps
 * the whole body inside the band that never failed, even after the
 * conversation text, tool schemas and system prompt are added. It is a
 * transport property of this deployment, not a documented API limit, so
 * `DSH_CODEX_MAX_IMAGE_BYTES` overrides it.
 *
 * It bounds the IMAGE contribution only. A request whose text alone exceeds the
 * transport is still refused by the transport, and no image budget can fix that.
 */
export declare const DEFAULT_MAX_REQUEST_IMAGE_BYTES: number;
/**
 * Image budget this process enforces, honouring the deployment override.
 *
 * Parsed as bytes and ignored when it is not a positive finite number, so a
 * typo cannot silently disable the guard by producing `NaN`.
 */
export declare function maxRequestImageBytes(env?: NodeJS.ProcessEnv): number;
/**
 * Replace the oldest images with that placeholder once the built request would
 * carry more than `maxBytes` of base64 image data.
 *
 * WHY THIS RUNS ON THE BUILT INPUT rather than on `options.messages` like the
 * other routes. Two image forms reach this wire and only one of them is a
 * message block: a pasted attachment arrives as `{ type: 'image', attachment }`,
 * but the tool-read images in issue #50 arrive as local markdown links
 * (`![](/describe-image/raw/sha256:…)`) that `mapUserText` fetches and inlines
 * while building. A message-level pass cannot see the second form at all, and
 * the shared `offloadOldestRequestImages` additionally does not recurse into
 * `tool-result` content — so measuring here, after every form has become an
 * `input_image` item, is the one place that bounds what actually goes out.
 *
 * The oldest occurrences go first and durable history is untouched; only the
 * request about to be sent changes. A retry after a model fallback reuses the
 * bounded input instead of re-inflating it.
 *
 * @param input - the payload's `input` items, mutated in place.
 * @param maxBytes - base64 image budget for the whole request.
 * @returns how many images were replaced.
 */
export declare function offloadOldestInputImages(input: Array<Record<string, unknown>>, maxBytes?: number): number;
export declare function buildResponsesPayload(options: GenerateOptions, attachments: Pick<AttachmentStore, 'readImage'> & Partial<Pick<AttachmentStore, 'imageLimits'>>, localRawImages?: LocalRawImageOptions, outputVerbosity?: CodexOutputVerbosity | null, fastMode?: boolean, reasoningSummary?: CodexReasoningSummary | null, promptCacheKey?: string, wire?: ResponsesWireOptions): Promise<ResponsesPayload>;
/**
 * The same request with every tool change taken back out.
 *
 * This is the shape a backend that refuses the update channel gets: the complete
 * current declaration list at the head, no change messages, no deferred markers.
 * It is exactly what the line sent before the capability existed, so the fallback
 * costs a cache miss and nothing else.
 *
 * @param options - the request that was refused.
 * @returns a request the line can always send.
 */
export declare function withoutCodexToolChanges<T extends GenerateOptions>(options: T): T;
export declare const CODEX_BASE_INSTRUCTIONS_KIND = "model.base_instructions";
//# sourceMappingURL=responses-mapper.d.ts.map