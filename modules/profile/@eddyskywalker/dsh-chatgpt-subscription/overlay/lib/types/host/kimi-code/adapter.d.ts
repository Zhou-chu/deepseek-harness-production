import { type ProviderFailureClassification } from '../common/failure-classification.ts';
import { LlmAdapter, ReasoningEffortId, type GenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { PROVIDER_ID, reasoningEffortsFor } from './types.ts';
import { FileCredentialStore, FileModelSettingsStore, type KimiCodeCatalogModel, type KimiCodePreferenceStore } from './token-store.ts';
import { buildModelOptions, clearCachedCatalog } from './client.ts';
import { type AttachmentImageReader, type AttachmentVideoReader } from './mapper.ts';
import { type KimiMediaFilesUploader } from './media-files.ts';
import { type ResolvedRequestImages } from '../common/request-images.ts';
import type { ResolvedRequestVideos } from '../common/video-request.ts';
import { type GenerateOptions as NormalizedGenerateOptions } from '../common/llm-compat.ts';
import { KimiCodeAccountPool } from './account-pool.ts';
import type { KimiCodeWire } from '../../shared/kimi-code-contracts.ts';
/**
 * Transient-failure retry policy for the `kimi-code` route.
 *
 * Kimi Code fronts the model providers, so a call can fail with a 502/503/504
 * while the subscription and the credential stay perfectly usable. The service
 * publishes exactly this case, and the body is usually
 * `{"error":{"message":"Upstream model provider is temporarily unavailable.
 * Please try again in a moment.","type":"server_error"}}` — which is precisely a
 * message telling the client to try again.
 *
 * The retryable set is therefore:
 *
 * - `SERVER` — any 5xx, including that upstream-unavailable 502, and the
 *   overloaded 429 (`UPSTREAM_OVERLOAD_PATTERNS`). Overload shares the 429
 *   status with real back-pressure but not its meaning: it describes the state
 *   of the upstream engine, which every account behind this endpoint shares, so
 *   it is filed as the server condition it is and the pool is left alone;
 * - `RATE_LIMIT` — a 429 that is genuine back-pressure ("too many requests"),
 *   which the documentation describes as transient and which does belong to the
 *   account that hit it, so rotation on it still earns its keep;
 * - `TRANSPORT` — a connection that failed to carry the response: none at all,
 *   a body severed mid-stream (`streamFailure`), or a stream that ended without
 *   its terminal event (`assertStreamComplete`).
 *
 * Deliberately outside the set:
 *
 * - `TIMEOUT` — the idle watchdog can expire after upstream has accepted the
 *   long prompt even when no response headers came back. Automatically sending
 *   that prefix again would repeat cache writes and spend allowance without
 *   evidence that another attempt can answer, so this verdict ends the attempt.
 *
 * - `INVALID_CREDENTIAL` — a rejected access token fails identically on every
 *   attempt;
 * - `PROVIDER_ERROR` — a 400, a 401 that is really a plan-entitlement refusal,
 *   or a 403 quota limit. Retrying a quota that resets in hours against the
 *   SAME account only burns requests and delays the message the user needs to
 *   see, so none of it is retried; a 403 limit still rotates to another account
 *   when the pool holds one, which is a routing decision rather than a retry;
 * - `ABORTED` — the caller already cancelled.
 *
 * The DSH normal defaults would apply anyway; stating the values here pins them
 * so this route never retries less than the rest of the plugin.
 */
export declare const KIMI_CODE_RETRY_POLICY_CONFIG: {
    mode: 'normal';
    maxRetries: number;
    retryableCodes: string[];
    backoff: {
        initialDelayMs: number;
        maxDelayMs: number;
        jitterRatio: number;
    };
};
/** Configured effort when the model supports it, else the adapter's preference order. */
export declare function resolveDefaultReasoningEffort(efforts: readonly string[], configuredEffort?: string | null): ReasoningEffortId | undefined;
/**
 * What one failed response means for the retry policy.
 *
 * The service overloads a single status for unrelated problems — a 401 covers
 * both "your token is bad" and "your plan does not include k3", and a 429
 * covers both ordinary back-pressure and a spent quota that must not be
 * retried. The body text is what separates them, so the classification reads
 * it rather than trusting the status alone.
 */
/** What the account pool may do with one failed attempt. */
export type KimiPoolAction = 'retry-same-account' | 'cooldown-and-rotate' | 'mark-auth-failed' | 'none';
export interface KimiFailureClassification extends ProviderFailureClassification {
    /** Account-pool side effect, kept separate from the retry code. */
    poolAction: KimiPoolAction;
    /** DSH error code; decides whether the route retries. */
    code: string;
    /** Message shown to the user, with the provider's own text appended. */
    message: string;
    /** True only when the failure is worth retrying. */
    retryable: boolean;
    /**
     * 本次失败是不是上游引擎过载（正文命中 `UPSTREAM_OVERLOAD_PATTERNS`）。
     *
     * 单列成一个字段，是因为「过载」这条信息号池需要、而 code 本身已经不够用了：
     * 过载要可重试（harness 的退避重试正是为它准备的），所以它必须留在
     * retryable 集合里；但过载不是任何账号的错，所以它绝不能被当成账号级限流
     * 写进冷却。code 只有一个，说不了这两件事；`accountScoped` 也只回答「能不能
     * 换号」，不回答「要不要冷却」——真正限流时答案是「能换号、也要冷却」，
     * 过载时是「不必换号、更不必冷却」。两条路都可重试却必须分开处理，所以这里
     * 把归属显式带出来，而不是让调用方拿状态码去猜：同一个 429 状态码同时承载
     * 这两种含义，而这正是本缺陷的成因。
     */
    upstreamOverload: boolean;
    /**
     * True when the refusal belongs to THIS account alone, so another pooled
     * account may still serve the same request.
     *
     * A spent usage window is the case that matters, and this service reports it
     * as a 403 — neither a bad credential nor retryable back-pressure, so nothing
     * in the code or the message says "rotate". Asking the same account again
     * cannot help; taking it out of rotation until its window resets lets the next
     * account answer, and each account in the pool carries its own quota.
     *
     * False for every verdict that belongs to the request or to the plan: an
     * entitlement refusal, a malformed body, ordinary overload. Rotating on one of
     * those would spend every account in the pool to learn the same answer from
     * each of them.
     */
    accountScoped: boolean;
}
/** Short, single-line excerpt of one error body, safe to show a user. */
export declare function summarizeFailureBody(raw: string): string;
/**
 * Whether one failure detail is the gateway refusing a body for its SIZE.
 *
 * The managed gateway answers an oversized request with
 * `total message size 5943865 exceeds limit 2097152` and no status beyond 400:
 * the figures are bytes, and the wording matches nothing the shared overflow
 * detector looks for. It is recognized HERE rather than in
 * `common/context-overflow.ts` on purpose — that detector is shared by every
 * route in this plugin, so a Kimi-specific sentence added there would
 * reclassify other lines' failures on wording they never send.
 */
export declare function isKimiBodySizeRefusal(detail: string): boolean;
/** Whether one 404 body is the service refusing a cited file rather than the model. */
export declare function isMissingResourceBody(bodyText: string): boolean;
/** One readable media occurrence this request intends to upload. */
export interface PlannedMediaReference {
    /** Durable attachment id the block cites; the key the mapper looks it up by. */
    readonly attachmentId: string;
    /** Which wire field cites it afterwards. */
    readonly kind: 'image' | 'video';
    /** Media type the upload states as its purpose-carrying type. */
    readonly mediaType: string;
    /** Decoded bytes, ready to upload. */
    readonly data: Uint8Array;
}
/**
 * Which occurrences of one request would be uploaded, if any.
 *
 * Nothing is uploaded here and no network is touched: this only decides WHICH
 * readable occurrences the reference path would cover, so the body-fit guard can
 * measure the body that will actually be sent instead of measuring an inline
 * body the reference path would never produce.
 *
 * An occurrence is eligible when all four hold, and each exclusion is load
 * bearing:
 *
 * - the wire is OpenAI-compatible — the Anthropic surface documents no hosted
 *   media and must upload nothing at all;
 * - the selected model declares the matching modality — sending a purpose the
 *   model cannot read uploads bytes nobody will look at;
 * - the occurrence resolved to `inline`, i.e. its bytes were actually read —
 *   an unreadable media has nothing to upload and keeps its placeholder;
 * - the occurrence cites a durable attachment, because only that is what a
 *   reference can be keyed by.
 */
export declare function planMediaReferences(input: {
    wire: KimiCodeWire;
    imageAccepted: boolean;
    videoAccepted: boolean;
    images: ResolvedRequestImages;
    videos: ResolvedRequestVideos;
}): PlannedMediaReference[];
/**
 * Attachment ids one built request STILL sends as media occurrences.
 *
 * Two stages can take an occurrence away, and both run before a reference could
 * be cited:
 *
 * - the image/video budget pass replaces the oldest occurrences with a text
 *   placeholder, and
 * - the body-fit loop replaces more of them when the real serialized body is over
 *   the ceiling.
 *
 * An occurrence either stage removed is no longer part of the request, so
 * uploading it would pay for bytes nobody reads and mint a reference nothing
 * cites. The upload set is therefore read off the FINAL build rather than off
 * what was merely readable when the request was planned.
 *
 * Tool results nest their own content, and a `read_image` result carries its
 * pixels there, so the traversal recurses exactly the way the budget does.
 */
export declare function mediaAttachmentIdsIn(options: NormalizedGenerateOptions): Set<string>;
/**
 * The placeholder reference maps one planned set measures the body with.
 *
 * Returned separately for images and videos because the mapper keys them by
 * field, not by kind.
 */
export declare function plannedReferenceMaps(planned: readonly PlannedMediaReference[]): {
    imageReferences: Map<string, string>;
    videoReferences: Map<string, string>;
};
/**
 * Classify one non-2xx response for the retry policy.
 *
 * @param status - HTTP status the service answered with.
 * @param bodyText - raw response body, used to separate overloaded statuses.
 */
export declare function classifyKimiFailure(status: number, bodyText: string): KimiFailureClassification;
/**
 * How long one account stays out of rotation after it reports a spent limit.
 *
 * The reset instant is read from the body whenever the service states one — as a
 * numeric field, or as an instant carrying its own zone — and the length of the
 * window the service names is used otherwise. The zone is required for that
 * instant because an unqualified one is ambiguous, and a cooldown computed from
 * the wrong zone is either hours too long or already over; where the body is
 * ambiguous the window length is the honest answer.
 *
 * Both ends of the range are load-bearing. A reset instant barely in the future
 * would otherwise read as no cooldown at all and put the account straight back
 * into rotation to be refused again; and a reset instant already in the past
 * (a stale cache, a clock skew) falls back to the window length above rather
 * than to no cooldown at all.
 */
export declare function accountLimitCooldownMs(bodyText: string, now?: number): number;
export interface KimiCodeAdapterOptions {
    fetchFn?: typeof fetch;
    attachments?: AttachmentImageReader;
    /**
     * Video reader seam.
     *
     * DSH's attachment service stores images only, so a deployment that produces
     * video references injects the reader here. Absent, video occurrences degrade
     * to an explicit text placeholder rather than silently vanishing.
     */
    videos?: AttachmentVideoReader;
    /** Live catalog loader seam; defaults to the managed `/models` call. */
    loadCatalog?: () => Promise<KimiCodeCatalogModel[]>;
    /**
     * Hosted-file uploader seam.
     *
     * Production builds one through {@link createMediaFilesUploader} with THIS
     * adapter's transport, so an upload and the chat request that cites it travel
     * the same fetchFn — a test or a deployment that swaps the transport must not
     * be bypassed by a module-level singleton holding its own.
     *
     * The cache is the point of the seam being shared across requests: one
     * instance lives for the adapter's lifetime, so the same clip is uploaded once
     * per account rather than once per turn.
     */
    mediaFiles?: KimiMediaFilesUploader;
    /**
     * Whether a request may state an account preference from the prefix cache.
     *
     * A live getter rather than a captured boolean: the switch is volatile in
     * settings, and a captured value would keep routing by an answer the user has
     * already changed. Absent means enabled — the behaviour the routing has when
     * nothing turns it off.
     */
    cacheAffinity?: () => boolean;
}
/**
 * Longest edge of the request version this route asks the attachment store for.
 *
 * Kimi's own CLI downscales an oversized image to a 2000 px long edge by default,
 * so a screenshot its client would send at 2000 px must not be handed to this
 * route at the shared 1024 px ceiling: that kept a screenshot the model could
 * read at 2000 px legible-sized only by dropping and re-reading it. The
 * encoded-byte target is deliberately NOT raised with it — 256 KiB per request
 * version still fits four images inside the shared 1.5 MB budget — and an image
 * already inside this edge is still sent as stored, so small images, references
 * without dimensions and the body-fit ceiling all behave exactly as before.
 */
export declare const KIMI_CODE_REQUEST_IMAGE_MAX_EDGE = 2000;
/**
 * Persist the cache facts a status card needs to survive a restart.
 *
 * Written at the end of every request, from the same numbers the in-memory
 * totals just recorded. The process forgets them at exit, and the expiry hint
 * depends on knowing how long a conversation sat idle before it was resumed —
 * the moment the hint matters is the moment memory no longer has the answer.
 *
 * The prompt size is this request's own (cache read + fresh input), not the
 * rolling sum: the hint describes what the NEXT turn would have to reprocess.
 */
/**
 * How this route carries a mid-conversation tool change, or undefined for none.
 *
 * Three gates decide whether the route gets one at all: the model accepts
 * message-level declarations, the request travels the OpenAI-compatible surface
 * (the Anthropic one documents no such field), and no operator opted out. A
 * model that fails any gate keeps the old shape, in which every request carries
 * the complete tool list.
 *
 * The mode is `in-history`, not `addition-only`: both append an addition, but
 * only `in-history` also expresses a removal by appending a note. Under
 * `addition-only` a revoked tool is deleted from the declaration list, the
 * top-level `tools` array shrinks, and the prefix cache is thrown away.
 * @param modelId - exact model id.
 * @param catalog - live catalog, possibly empty when offline.
 * @returns the tool-update mode, or undefined when this route must resend everything.
 */
export declare function toolUpdateMode(modelId: string, catalog: readonly KimiCodeCatalogModel[]): 'in-history' | undefined;
/** How long a cold-start follower waits for the leader warming the same prefix. */
export declare const COLD_START_WARMUP_WAIT_MS = 2500;
/** Forget every remembered prefix and release every waiting follower. */
export declare function resetColdStartSingleflightForTests(): void;
/** The prefix identity shared by requests on one region/model. */
export declare function prefixGroupKey(region: string, options: NormalizedGenerateOptions): string | undefined;
/** The cache group on one account; cross-account warmth is never inferred. */
export declare function coldStartGroupKey(region: string, options: NormalizedGenerateOptions, accountScope: string): string | undefined;
/** Whether this account's prefix is still warm under the measured Kimi TTL. */
export declare function isWarmPrefixGroup(region: string, options: NormalizedGenerateOptions, accountScope: string, now?: number): boolean;
export declare class KimiCodeAdapter extends LlmAdapter {
    private readonly store;
    private readonly modelSettings;
    private readonly preferences?;
    private readonly options;
    /**
     * Rotation pool, or null for the single stored credential.
     *
     * Only the plugin entry installs one, because it owns the pool's storage; an
     * adapter built without one must keep working off the one credential file and
     * must not create pool state of its own.
     */
    private readonly accountPool;
    constructor(store?: FileCredentialStore, modelSettings?: FileModelSettingsStore, preferences?: KimiCodePreferenceStore | undefined, options?: KimiCodeAdapterOptions, accountPool?: KimiCodeAccountPool);
    /**
     * The uploader this adapter cites files through, built on first use.
     *
     * Built lazily for two reasons: a turn with no media pays nothing, and a test
     * that stubs the global transport before the first request still reaches the
     * default uploader, because the transport is read at construction rather than
     * at module load.
     *
     * Deliberately NOT {@link kimiMediaFiles}, the module-level singleton: that one
     * captured the global `fetch` when this module was imported, so an adapter
     * given its own transport would upload through a different one than it chats
     * through — the one thing this route must not do, since the reference it gets
     * back is only meaningful to the endpoint the chat request goes to.
     */
    private mediaUploader;
    /** The shared uploader, created on first use with THIS adapter's transport. */
    private mediaFiles;
    /**
     * Upload every planned occurrence under ONE account and collect its references.
     *
     * The credential, base URL and scope are the ones the chat request about to be
     * sent will use, which is what makes a reference citable at all: an id minted
     * for another account or another deployment is not assumed to be readable.
     *
     * A failure is contained per occurrence. Uploading is an optimisation — the
     * inline path always works — so a refused, overloaded or unreachable upload
     * endpoint leaves THAT media inline and the turn runs. What is never
     * contained is a cancellation: `signal` aborted, or an AbortError out of the
     * transport, is a turn the caller deliberately stopped, and continuing to send
     * the chat request would answer it anyway.
     *
     * This deliberately touches no account state: a 401/403/404/405/413/5xx or a
     * network failure of the UPLOAD is a fact about the hosted-file endpoint, not
     * a verdict on this account's quota, so it neither cools nor retires the
     * account. The chat request's own classification owns that decision.
     */
    private uploadPlannedReferences;
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    imageRequestTarget(_provider: string, _model: string, image: ImageAttachmentRef): {
        width: number;
        height: number;
        maxPixels: number;
        maxBytes: number;
    } | {
        width: number;
        height: number;
        maxBytes: number;
    };
    private settings;
    /** Whether this deployment routes by warm prefix cache; on unless switched off. */
    private cacheAffinityEnabled;
    /**
     * Which accounts this request would rather be served by, when the prefix cache
     * can say something useful about it.
     *
     * The service keeps one prefix cache per account, so rotation — which knows
     * cooldowns, tokens and last use, never prompt content — can spend a request on
     * an account that has never seen this prompt while another one has it hot. Both
     * facts needed to do better are already in this process: the cold-start gate
     * records which (prefix, account) pairs are warm, and the quota cache says how
     * much each account has left.
     *
     * Returns undefined — no preference at all — wherever a preference would be a
     * guess: the switch is off, there is no pool or only one account, the pool
     * document cannot be read, a region cannot be resolved, or no account has this
     * prefix warm. The pool then applies its rotation strategy exactly as it would
     * have without this method.
     *
     * @param pool - The account pool serving this route, or null when none is installed.
     * @param options - The request about to be sent; its system prompt, tools and
     *   static bootstrap are what decide the prefix identity.
     * @returns a preference for the pool, or undefined for "strategy decides".
     */
    private cacheAffinityHint;
    /**
     * Catalog for the picker: the live managed listing when reachable, the
     * shipped fallback otherwise, narrowed by the user's enabled selection.
     */
    private catalog;
    /**
     * The single window this line reports AND budgets against.
     *
     * The resolution lives here, in the one place both readers go through, rather
     * than at each call site: `resolveModel` publishes this number to DSH (which
     * computes its compaction threshold from it) and `requestStream` sizes the
     * completion budget with it, so two independent resolutions would let the
     * promise and the budget drift apart.
     *
     * By default the window is published exactly as declared, and a user override
     * is an ordinary declared window: an explicit 1M is the model's advertised
     * capacity as this user chose it, and silently shrinking it would take away
     * the context they asked for. A session that outgrows the byte ceiling is
     * recovered at the wall (CONTEXT_OVERFLOW_CODE), not pre-emptively summarized.
     *
     * A deployment that would rather compact BEFORE the wall sets
     * DSH_KIMI_CODE_BYTES_PER_TOKEN, and then the override is bounded like every
     * other window — see {@link effectiveContextWindow}.
     */
    private contextWindowFor;
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, modelId: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
    private requestStream;
    /**
     * What one in-band failure becomes once the pool has been told what the
     * verdict means for it.
     *
     * Reclassification and the pool reaction are separate because they answer
     * different questions about the same classification: the code decides whether
     * the harness retries, `accountScoped` decides whether a retry could land
     * somewhere that can answer. The mapper can supply only the first, which is
     * why the wire object is recorded there and read here.
     *
     * The body is the one a non-2xx response would have carried, so every pattern
     * below reads exactly what the HTTP branch reads and a limit cannot mean one
     * thing as a status and another as an event. The request itself is NOT
     * re-issued: its body is already open and part-read, and the harness retry
     * policy owns the repeat.
     */
    private inBandStreamFailure;
}
export { clearCachedCatalog, buildModelOptions, reasoningEffortsFor, PROVIDER_ID };
//# sourceMappingURL=adapter.d.ts.map