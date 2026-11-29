/**
 * Provider-wire mapping for the Kimi Code coding endpoints.
 *
 * Two surfaces serve the same models:
 *
 * - the OpenAI-compatible `/coding/v1/chat/completions`, which is what the
 *   official CLI configures for its managed provider and therefore the default
 *   here; and
 * - the Anthropic-compatible `/coding/v1/messages?beta=true`, which authenticates
 *   with `x-api-key` rather than a bearer token.
 *
 * Both are mapped here, and both streams are normalized into DSH's block/delta
 * vocabulary.
 *
 * Two Kimi-specific behaviours shape the request builders:
 *
 * 1. Thinking is selected with `reasoning_effort` and accepts only
 *    low/high/max; anything else the client sends is answered with HTTP 400, so
 *    a caller's broader effort vocabulary is narrowed here rather than passed
 *    through. Thinking off is expressed as `thinking: {type: "disabled"}`.
 * 2. When thinking is on, Kimi requires `reasoning_content` on an assistant
 *    message that also carries tool calls — the service answers 400
 *    "thinking is enabled but reasoning_content is missing" otherwise. Reasoning
 *    blocks are therefore replayed on the OpenAI wire, unlike the sibling routes
 *    which drop them.
 *
 * See https://www.kimi.com/code/docs/en/kimi-code/error-reference.html
 */
import { type OutboundContentBlock, type GenerateOptions, type Message, type StreamChunk } from '../common/llm-compat.ts';
import { normalizeKimiToolSchema } from '../common/tool-schema.ts';
import { estimatedInputTokens } from '../common/prompt-estimate.ts';
import { ReasoningKeyDialect as SharedReasoningKeyDialect } from '../common/reasoning-dialect.ts';
export { estimatedInputTokens, normalizeKimiToolSchema };
import { MAX_MESSAGE_BODY_BYTES, MAX_REQUEST_IMAGE_BYTES, MAX_REQUEST_VIDEO_BYTES, MAX_VIDEO_MESSAGE_BODY_BYTES, NO_RESOLVED_IMAGES, REQUEST_IMAGE_MAX_EDGE, collectRemainingImageKeys, offloadOldestRequestImages, offloadRequestImagesWithStickyBudget, requestImageKey, requestImageTarget, resolveRequestImages, type AttachmentImageReader, type ResolvedRequestImage, type ResolvedRequestImages, type StickyImageOffloadResult } from '../common/request-images.ts';
export { MAX_MESSAGE_BODY_BYTES, MAX_REQUEST_IMAGE_BYTES, MAX_REQUEST_VIDEO_BYTES, MAX_VIDEO_MESSAGE_BODY_BYTES, NO_RESOLVED_IMAGES, REQUEST_IMAGE_MAX_EDGE, collectRemainingImageKeys, offloadOldestRequestImages, offloadRequestImagesWithStickyBudget, requestImageKey, requestImageTarget, resolveRequestImages, type AttachmentImageReader, type ResolvedRequestImage, type ResolvedRequestImages, type StickyImageOffloadResult, };
export { DEFAULT_LOW_REQUEST_IMAGE_BYTES, lowRequestImageBytes } from './types.ts';
import { offloadOldestRequestVideos as offloadVideosWithinBudget, requestHasVideo, resolveRequestVideos, type AttachmentVideoReader, type ResolvedRequestVideos } from '../common/video-request.ts';
export { offloadVideosWithinBudget as offloadOldestRequestVideos, requestHasVideo, resolveRequestVideos, type AttachmentVideoReader, type ResolvedRequestVideos, };
import type { KimiCodeReasoningEffort, KimiCodeRequestDiagnostic, KimiCodeWire } from '../../shared/kimi-code-contracts.ts';
import { KimiToolArgumentGuard } from './tool-argument-guard.ts';
/**
 * Wire keys an OpenAI-compatible response can carry reasoning under.
 *
 * The Chat Completions ecosystem never standardized one. Kimi answers with
 * `reasoning_content`; newer vLLM builds renamed the field to `reasoning` and
 * accept only that name on the request side, and gateways in between use
 * `reasoning_details`. The first entry doubles as the default for a request
 * made before any response has been seen.
 */
export declare const KNOWN_REASONING_KEYS: readonly ["reasoning_content", "reasoning_details", "reasoning"];
/** Default outbound reasoning key, used until a response proves otherwise. */
export declare const DEFAULT_REASONING_KEY: string;
/**
 * How one `reasoning_details` fragment arrived on the wire.
 *
 * - `string` — the older bare-string spelling of the whole field;
 * - `summary` — a visible summary element: official `type: 'summary'`, no
 *   `type` at all, or the `reasoning.summary` gateway spelling;
 * - `encrypted` — official opaque provider state, which carries no visible text;
 * - `text` — the `reasoning.text` compatibility spelling.
 *
 * The form is recorded because the same text has to be written back in the shape
 * it arrived in: a bare string must not become an array, and an official
 * encrypted element must stay one.
 */
export type ReasoningForm = 'string' | 'text' | 'summary' | 'encrypted';
/**
 * One reasoning fragment, together with how it arrived.
 *
 * The key is carried per fragment rather than per message because one delta can
 * legitimately carry several at once: Kimi answers under `reasoning_content`,
 * gateways add `reasoning_details`, and newer vLLM builds reply under
 * `reasoning`. Stopping at the first field loses text the service already
 * charged for, and flattening every field onto one outbound key is what makes a
 * replay read as a field the peer never sent.
 *
 * An encrypted fragment is the one shape with no visible text: its `text` is ''
 * and its payload stays in `encrypted`, which is opaque provider state and is
 * never decoded, rendered, or logged.
 */
export interface ReasoningFragment {
    /** Wire field the fragment arrived under. */
    readonly key: string;
    /** Wire form, only meaningful when `key` is `reasoning_details`. */
    readonly form?: ReasoningForm;
    /** Element `type` exactly as received; absent when the element carried none. */
    readonly wireType?: string;
    /** Element index: the wire's own number, else the element's position. */
    readonly index?: number;
    /** Opaque encrypted provider state (`form: 'encrypted'`); never text. */
    readonly encrypted?: string;
    /** Visible text; always '' for an encrypted fragment. */
    readonly text: string;
}
/**
 * Every reasoning fragment one inbound object (a stream delta or a message)
 * carries, in a fixed, documented order.
 *
 * `reasoning_content` comes first and `reasoning` last because that is the
 * order of {@link KNOWN_REASONING_KEYS}: the Kimi field is the one this route is
 * documented against and `reasoning` is the newer vLLM rename, so a delta
 * carrying both keeps its text in the order a single-key endpoint would have
 * produced it in. A `reasoning_details` array keeps its arrival order; `index` is
 * carried as metadata and never reorders it (see reasoningDetailFragments).
 */
export declare function reasoningFragmentsOf(source: unknown): ReasoningFragment[];
/**
 * Per-endpoint reasoning-field dialect: observes what the endpoint actually
 * sends, and echoes thinking back under the same key.
 *
 * Sending `reasoning_content` to an endpoint that only reads `reasoning` is not
 * a cosmetic mismatch — preserved thinking then reports the thinking as
 * missing, so the model loses the reasoning chain of every prior assistant
 * turn. Detection never clears: a response with no reasoning keeps the last
 * known dialect, and an endpoint that switches is adapted on its next reply.
 */
export declare class ReasoningKeyDialect extends SharedReasoningKeyDialect {
    /**
     * Every reasoning fragment one inbound delta carries, remembering the dialect.
     *
     * The FIRST string-shaped fragment names the key this endpoint speaks, which is
     * exactly the field the earlier single-match read picked: an endpoint answering
     * under `reasoning_content` keeps that outbound key even when the same delta
     * also carries a sibling field, so learning does not change just because a peer
     * became chattier.
     *
     * An element of a `reasoning_details` ARRAY never teaches the dialect: the
     * outbound key must be a field that takes a plain string, and array elements
     * could only teach `reasoning_details`, which on that wire is an array. A bare
     * string `reasoning_details` still teaches it, because that spelling really is
     * a string.
     */
    observeAll(source: unknown): ReasoningFragment[];
    /** First reasoning fragment on an inbound message or delta, remembering its key. */
    observe(source: unknown): string | undefined;
}
/**
 * The reasoning key an outbound assistant message should use.
 *
 * Exposed for tests and for the request builder, which builds outside any
 * stream state.
 */
export declare function outboundReasoningKey(): string;
/** Reset the learned dialect. Test seam only. */
export declare function resetReasoningDialect(): void;
/**
 * Sanitize one id into the shape the service accepts, without dedup.
 *
 * Exported because the request builders and the stream readers must agree on
 * the result, and the guarantee callers actually rely on is that this is
 * idempotent: sanitizing an already-sanitized id returns it unchanged, so an id
 * that has been through here once stays stable across every later turn.
 *
 * Use {@link ToolCallIdNormalizer} instead wherever more than one id in the
 * same request must be kept distinct.
 */
export declare function clampToolCallId(id: string): string;
/**
 * Assigns collision-free tool-call ids across one request.
 *
 * Truncation alone is not injective: two ids sharing a 64-character prefix
 * clamp to the same value, and a later tool result then resolves against the
 * wrong call. This maps each raw id to a unique sanitized id, appending
 * `_2`, `_3`, … on collision, and returns the same answer for the same
 * input for the lifetime of the normalizer.
 *
 * One normalizer serves one request (or one stream), so the mapping is
 * request-scoped by construction: a conversation whose history is replayed
 * re-derives the same assignment from the same inputs, which is what keeps
 * a tool result answerable by the call it belongs to.
 */
export declare class ToolCallIdNormalizer {
    private readonly assigned;
    private readonly used;
    /** The unique sanitized id for `id`, stable for the life of this normalizer. */
    normalize(id: string): string;
}
/**
 * Service limits on the request shape, from the official error reference.
 *
 * Both were documented as hard 400s, so exceeding them costs the whole turn
 * rather than degrading gracefully — which is why the request is trimmed to fit
 * instead of being sent and rejected.
 */
export declare const MAX_STOP_SEQUENCES = 5;
export declare const MAX_STOP_SEQUENCE_BYTES = 32;
/**
 * Whether one request asks the service to keep reasoning across turns.
 *
 * Kimi's models reason by default and the official CLI ships Preserved Thinking
 * ON (`[thinking] keep = "all"`), which is what its own error reference assumes
 * when it demands `reasoning_content` on every assistant message. An
 * environment opt-out exists for a deployment that would rather not pay for the
 * replayed reasoning tokens.
 */
export declare function preserveThinkingEnabled(env?: NodeJS.ProcessEnv): boolean;
/**
 * Trim stop sequences to what the service accepts.
 *
 * At most five entries, each at most 32 bytes; a longer sequence is dropped
 * rather than truncated, because a shortened stop string would halt generation
 * at the wrong place — silently changing the answer is worse than not stopping.
 */
export declare function stopSequences(stop: readonly string[] | undefined): string[];
/**
 * Narrow a caller's effort onto the levels Kimi accepts.
 *
 * DSH exposes low/high/max/none for these models, but a conversation can hold
 * an effort chosen for a different provider, so the broader vocabulary the rest
 * of the plugin uses is mapped rather than rejected: an unknown value would be
 * answered with HTTP 400 and fail the turn.
 */
export declare function mapReasoningEffort(effort: string | undefined | null): KimiCodeReasoningEffort | undefined;
/**
 * Thinking-token budget one Anthropic-route level asks for.
 *
 * Kimi's Anthropic surface takes the standard `thinking` block, so the budget is
 * derived from the same three levels the OpenAI surface uses.
 */
export declare function thinkingBudgetFor(effort: KimiCodeReasoningEffort | undefined, maxTokens: number): number | undefined;
/**
 * Media a single request build may carry.
 *
 * Passed as one object so adding a media kind never grows a positional
 * signature the existing callers already bind.
 */
export interface RequestMediaOptions {
    /** Videos read for this request; absent means none are readable. */
    videos?: ResolvedRequestVideos;
    /** Whether the selected model declares video input. */
    videoAccepted?: boolean;
    /**
     * Whether the selected model accepts message-level tool declarations
     * (`messages[].tools`), Kimi's `dynamically_loaded_tools` capability.
     */
    messageTools?: boolean;
    /**
     * Hosted references this request already uploaded, keyed by ATTACHMENT ID.
     *
     * The value is the `ms://<id>` reference the upload returned, and citing it
     * instead of the bytes is the whole point: the service reads the stored file,
     * so the body carries a ~20-byte URL where it used to carry a megabyte of
     * base64. Only the OpenAI-compatible surface documents this; the Anthropic
     * one keeps its inline block (see anthropicUserContent).
     *
     * A miss is not an error: an occurrence with no entry here is sent exactly as
     * it always was (inline when readable, the unavailable placeholder when not),
     * which is what makes a per-media upload failure degrade instead of fail.
     */
    imageReferences?: ReadonlyMap<string, string>;
    /** Hosted video references, keyed by attachment id; see imageReferences. */
    videoReferences?: ReadonlyMap<string, string>;
}
/**
 * Stability tier for an initial bootstrap reminder message (`1` = most static, `4` = session-scoped).
 *
 * The harness appends bootstrap reminders (`agent-instructions`, `runtime-context`,
 * `progress-updates-language`, `skill-catalog`) AFTER the first user prompt (or
 * after the retained tail following a compaction checkpoint). Because Kimi's
 * prefix cache matches strictly from byte 0, leaving the dynamic user prompt at
 * index 0 prevents subagents, forked sessions, and post-compaction turns from
 * sharing the ~8,300-token `AGENTS.md` + `skill-catalog` prefix.
 *
 * Mid-conversation delta reminders (`Updated instructions from:`, `Additional
 * instructions from:`, `Instructions removed:`, `The available skill catalog changed.`)
 * return `null` so they stay anchored at the exact history position where they
 * arrived (append-only in-history).
 */
export declare function classifyBootstrapUserMessage(message: Message): 1 | 2 | 3 | 4 | null;
/**
 * Deterministic entropy-sorted ordering for leading bootstrap reminders.
 *
 * 1. Within the leading pre-assistant `user` message run, orders the first
 *    occurrence of each bootstrap tier (`1: progress-updates-language` ->
 *    `2: agent-instructions` -> `3: skill-catalog` -> `4: runtime-context`)
 *    ahead of the dynamic `user` prompt (`5`).
 * 2. When the surface starts with a `compact-checkpoint` that shadowed the
 *    original bootstrap run and the harness re-injected Tier 1/2/3 reminders
 *    after the retained tail, hoists the first occurrence of Tier 1/2/3 ahead
 *    of `compact-checkpoint` so the ~21k static prefix stays intact across
 *    compaction boundaries and every step after compaction.
 */
export declare function orderStaticPrefixMessages(messages: readonly Message[]): Message[];
/**
 * One `reasoning_details` element, rebuilt from the provenance the stream
 * recorded.
 *
 * Each variant is written back in the shape it arrived in: `text` and `summary`
 * keep the wire `type` they were sent with (a summary may legitimately have
 * none), `encrypted` keeps the opaque payload verbatim, and no variant invents
 * an `index` the wire did not carry.
 */
export type ReplayedReasoningDetail = {
    readonly form: 'text';
    readonly text: string;
    readonly index?: number;
} | {
    readonly form: 'summary';
    readonly summary: string;
    readonly wireType?: string;
    readonly index?: number;
} | {
    readonly form: 'encrypted';
    readonly encrypted: string;
    readonly wireType?: string;
    readonly index?: number;
};
/**
 * Reasoning of one assistant message, split by the wire shape it arrived in.
 *
 * `fields` holds text that belongs under a plain string field, `detailsString`
 * is the older bare-string `reasoning_details` value (which must stay a
 * string), and `details` holds array elements; `joined` is everything
 * concatenated, which is what a message with no provenance still sends.
 */
export interface ReplayedReasoning {
    /** Text per plain string field, in first-seen order. */
    readonly fields: ReadonlyArray<{
        readonly key: string;
        readonly text: string;
    }>;
    /** The legacy bare-string `reasoning_details` value, when one was recorded. */
    readonly detailsString?: string;
    /** `reasoning_details` elements rebuilt from their provenance, in wire order. */
    readonly details: ReadonlyArray<ReplayedReasoningDetail>;
    /** Every reasoning block concatenated, used when no provenance survives. */
    readonly joined: string;
}
/**
 * One complete tool definition, in the shape the function-calling wire wants.
 *
 * The service rejects a bare tool name: a message-level declaration must carry
 * the same name/description/parameters triple the top-level list carries, so
 * the caller cannot pass a reference and let the model guess.
 */
export interface DynamicToolDeclaration {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
}
/**
 * A tool declaration that belongs to a message rather than the request.
 *
 * DSH has no message-level tool field, so the producer sets this symbol on a
 * system-role {@link Message} to ask for one. A symbol is used rather than a
 * string key because every other reader of a message — the session log, the
 * transcript UI, another adapter — must not start seeing a field it cannot
 * honor; the property is invisible to them and only this mapper looks for it.
 */
export declare const MESSAGE_TOOLS: unique symbol;
/**
 * Serializable key the declaration travels under.
 *
 * A symbol alone is not enough: the session log persists messages through
 * JSON, which drops symbol-keyed properties, so a restored session would lose
 * every declaration and the model would believe it had tools the request no
 * longer carries. The declaration is therefore stored under a plain string key
 * AND the symbol, so in-process readers keep the exempt-from-`Object.keys`
 * behaviour while a round trip through persistence still reconstructs it.
 */
export declare const MESSAGE_TOOLS_KEY = "kimiCodeMessageTools";
/**
 * Attach message-level tool declarations to one system message.
 *
 * Two copies are written deliberately, and they differ in visibility:
 *
 * - the SYMBOL copy is non-enumerable, so a reader that inspects a message the
 *   ordinary way (the transcript UI, a sibling adapter) sees nothing new and
 *   cannot mistake an unhandled field for something it must act on;
 * - the STRING-KEYED copy is enumerable, because JSON persistence only
 *   serializes enumerable string keys and a declaration that vanishes on
 *   session resume is worse than one that is visible. Readers that do walk the
 *   keys will see `kimiCodeMessageTools`; the convention is that only this
 *   route's mapper interprets it.
 */
export declare function withMessageTools<T extends Message>(message: T, tools: readonly DynamicToolDeclaration[]): T;
/** Message-level tool declarations one message carries, when any. */
export declare function messageToolsOf(message: Message): readonly DynamicToolDeclaration[] | undefined;
/**
 * Re-attach declarations after a message has been through JSON.
 *
 * Persistence keeps the declarations but necessarily loses the symbol, so a
 * restored message exposes them only under {@link MESSAGE_TOOLS_KEY}. This
 * restores the symbol too, which is what makes a declaration survive a resumed
 * session instead of silently disappearing.
 */
export declare function rehydrateMessageTools<T extends Message>(message: T): T;
/** Build one `/chat/completions` body. */
export declare function buildOpenAIRequest(options: GenerateOptions, images?: ResolvedRequestImages, preserveThinking?: boolean, media?: RequestMediaOptions): Record<string, unknown>;
/**
 * Provenance kind the harness stamps on the side-channel title request.
 *
 * The title request runs on this route and borrows the conversation's session
 * id, but it is a DIFFERENT conversation: its system prompt and its (empty)
 * tool list have nothing to do with the prefix the session cached. Naming the
 * kind is what lets the two be told apart without reading prompt text.
 */
export declare const SESSION_TITLE_SOURCE_KIND = "dsh-session-title-llm";
/**
 * Whether this request is the side-channel one that titles a session.
 *
 * A title request is asked on the same adapter, under the same session id, and
 * with the same credential as the conversation it titles - but it shares
 * nothing else with it. Left alone it would:
 *
 * - send the session's prompt cache key, so the service would route the title
 *   prompt at the entry the conversation cached;
 * - overwrite the session's prefix snapshot, so the next real turn would be
 *   told its system prompt or its tool list changed; and
 * - file its usage under the session, so the session's cache ratio would
 *   describe a prompt the session never sent.
 *
 * The detection is deliberately structural rather than a flag on the options:
 * the caller is the harness, and the harness states a title request by its
 * CONTENT, not by anything this route could switch on.
 *
 * @param options - The request about to be mapped.
 * @returns Whether the request is the side-channel title request.
 */
export declare function isSideChannelTitleRequest(options: GenerateOptions): boolean;
/**
 * Stable identifier for the conversation this request belongs to.
 *
 * The key is derived from the session identifier alone — never from message
 * content. The official agent keys its cache on the conversation (its
 * sessionId) so the key survives context compaction and multimodal churn
 * byte-for-byte. Deriving it from the first user message (as a fallback once
 * did) produces a key that CHANGES the moment compaction rewrites that first
 * message, silently re-routing the whole session to a cold cache entry and
 * collapsing the hit rate. A session that has no identity yet sends no key at
 * all rather than a key that will drift.
 */
export declare function promptCacheKey(options: GenerateOptions): string | undefined;
/**
 * The Anthropic beta that carries the context-management edit.
 *
 * `clear_thinking_20251015` is honoured only on the beta Messages API, so the
 * beta has to travel WITH the request; the official Kimi Anthropic protocol
 * asks for it on every thinking request (see the upstream
 * `kimiAnthropicProtocol`, which returns `betaFeatures: [CONTEXT_MANAGEMENT_BETA]`
 * for both the enabled and the disabled encoding).
 */
export declare const CONTEXT_MANAGEMENT_BETA = "context-management-2025-06-27";
/**
 * The Anthropic context edit that clears stale thinking blocks.
 *
 * The edit is what "keep the thinking across turns" means on this wire: the
 * service clears the thinking it has already consumed instead of replaying it,
 * so a preserved thinking block stays affordable.
 */
export declare const CLEAR_THINKING_EDIT = "clear_thinking_20251015";
/** Build one `/v1/messages` body. */
export declare function buildAnthropicRequest(options: GenerateOptions, images?: ResolvedRequestImages, media?: RequestMediaOptions, preserveThinking?: boolean): Record<string, unknown>;
/** Build the body for whichever endpoint serves `wire`. */
export declare function buildRequest(options: GenerateOptions, wire: KimiCodeWire, images?: ResolvedRequestImages, preserveThinking?: boolean, media?: RequestMediaOptions): Record<string, unknown>;
/**
 * What the body-fit loop actually did, so the remedy can describe it.
 *
 * Optional by design: a caller that has not run the loop leaves it undefined and
 * gets the composition-based message, so every direct assertion of this guard
 * keeps its exact text.
 */
export interface BodyFitContext {
    /** How many image occurrences the loop already replaced with a placeholder. */
    readonly droppedImages: number;
    /** How many sendable image occurrences the body still carries. */
    readonly sendableImagesRemaining: number;
    /** The overflow that remained after the last drop. */
    readonly excessBytes: number;
}
/**
 * Reject a request the service would refuse for its size.
 *
 * This is the most frequently reported 400 on the coding endpoint, and it is
 * worth catching locally for two reasons: the message can name the actual
 * remedy (DSH's compaction), and a request that cannot succeed should not be
 * sent at all. The measured size is the real serialized body, so it accounts
 * for tool schemas and inlined images the caller cannot easily estimate.
 *
 * The ceiling is the caller's when it passes one, because the text/image tier is
 * graded by model and only the caller knows which model the turn is for; omitted,
 * the guard resolves the model-less default (or the video tier) itself.
 *
 * The error code is CONTEXT_OVERFLOW_CODE, not PROVIDER_ERROR, because naming the
 * remedy in prose is not the same as being able to act on it: DSH forces a
 * compaction and retries the same step only for that one code, and every other
 * 400-shaped failure ends the turn. A byte ceiling is answered by the same
 * compression a token ceiling is — the conversation shrinks either way — so the
 * body of the message stays as specific as it was while the code becomes one the
 * host can recover from.
 *
 * @param body the request body about to be serialized and sent.
 * @param carriesVideo whether the request attaches video, which has its own tier.
 * @param context what the body-fit loop already did, when it ran.
 * @param limit the ceiling already resolved for this request's model.
 * @returns the serialized body, so a caller that is about to send it does not
 * serialize a body of up to tens of megabytes a second time.
 */
export declare function assertRequestBodyFits(body: Record<string, unknown>, carriesVideo?: boolean, context?: BodyFitContext, limit?: number): string;
/**
 * How a request body splits into the parts that share the ceiling.
 *
 * The body ceiling — 2 MB on the 256K tier, larger on the 1M tier — covers
 * images, conversation text, tool schemas and the system prompt together, but
 * only the first is compressible by dropping something. A
 * message that names which part dominates is the difference between a user who
 * compacts the conversation and a user who deletes images and fails again.
 */
export interface RequestBodyBreakdown {
    readonly totalBytes: number;
    readonly imageBytes: number;
    readonly toolSchemaBytes: number;
    readonly otherBytes: number;
}
/**
 * Measure one already-serialized body by composition.
 *
 * Image payload is found structurally (a base64 `data:` URL or an Anthropic
 * base64 source) rather than by searching for a marker substring, so a user
 * message that happens to contain that text cannot inflate the image share.
 */
export declare function requestBodyBreakdown(body: Record<string, unknown>, carriesVideo?: boolean): RequestBodyBreakdown;
/** One tool call accumulating across `chat/completions` deltas. */
interface PendingToolCall {
    blockIndex: number;
    id: string;
    name: string;
    arguments: string;
    started: boolean;
    guard?: KimiToolArgumentGuard;
}
/**
 * One failure the stream reported itself, as the wire stated it.
 *
 * The vocabulary travels with the object because the two wires do not spell a
 * transient failure the same way — an Anthropic frame is an `error` EVENT, an
 * OpenAI one an `error` field on an ordinary data frame — so the same verdict is
 * reached by two different rules, and the adapter cannot re-derive which one
 * applied from the wire it happened to send the request on.
 */
export interface KimiCodeInBandStreamError {
    /** Wire the event was read with; it selects the vocabulary it reclassifies by. */
    vocabulary: KimiCodeWire;
    /** The event's wire `error` object, as received. */
    error: Record<string, unknown>;
    /** The provider's own diagnostic, without this mapper's prefix. */
    message: string;
}
/**
 * One run of reasoning and how it arrived.
 *
 * Length, not text: the run describes where a slice of the block came from
 * without storing the thinking twice, which keeps the persisted replay state
 * small and keeps it a plain JSON value. An encrypted run has `length: 0` — it
 * carries no visible text, only the opaque payload that must be handed back.
 */
export interface ReasoningRun {
    /** Wire field the slice arrived under. */
    readonly key: string;
    /** Wire form, only meaningful when `key` is `reasoning_details`. */
    readonly form?: ReasoningForm;
    /** Element `type` exactly as received; absent when the element carried none. */
    readonly wireType?: string;
    /** Element index: the wire's own number, else the element's position. */
    readonly index?: number;
    /** Opaque encrypted provider state (`form: 'encrypted'`); never text. */
    readonly encrypted?: string;
    /** Length of the slice in the assembled block's text; 0 when there is none. */
    readonly length: number;
}
export interface KimiCodeStreamState {
    wire: KimiCodeWire;
    blocks: OutboundContentBlock[];
    current: {
        index: number;
        type: 'text' | 'reasoning';
        text: string;
    } | null;
    /**
     * Which wire field the reasoning text of each block arrived under.
     *
     * One block can mix fields: a delta may carry `reasoning_content` and
     * `reasoning` together, and consecutive deltas may alternate spellings without
     * the block boundary moving. Each run records the key and the LENGTH of its
     * slice rather than the slice itself, so the provenance never duplicates the
     * thinking it describes and a replay can put every slice back under the field
     * it came from. Keyed by block index and serialized by
     * {@link reasoningReplayState}.
     */
    reasoningRuns: Map<number, ReasoningRun[]>;
    /** wire tool index -> accumulating call (OpenAI route). */
    toolCalls: Map<number, PendingToolCall>;
    /** anthropic content-block index -> our block index. */
    contentIndexes: Map<number, number>;
    /** anthropic content index of the block currently open. */
    openContentIndex: number | null;
    hasContent: boolean;
    hasToolCall: boolean;
    finishReason: string | null;
    /**
     * An in-band failure, recorded just before the mapper throws on it.
     *
     * The mapper cannot tell whether anything has reached the caller yet and has
     * no other verdict to give the event; the adapter can, and reclassifies a
     * transient one from this while nothing has. Both wires record into the one
     * field because one request is served by one of them, never both.
     */
    streamError?: KimiCodeInBandStreamError;
    done: boolean;
    finished: boolean;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    /**
     * How the cache write above splits across the two TTL tiers.
     *
     * Read from the RESPONSE HEADERS rather than from the body: the service states
     * the totals in `usage`, and the per-tier split only in
     * `Msh-Usage-Cache-Write-Tokens-5m` / `...-1h`. The adapter reads them off the
     * `Response` it just received (the only place they exist) and writes them here,
     * so the rolling totals below have both halves. Absent headers leave both at
     * 0, which the contract defines as silence rather than as a claim.
     */
    cacheWrite5mTokens: number;
    cacheWrite1hTokens: number;
    reasoningTokens: number;
    /** Whether the upstream actually carried each optional usage field. */
    cacheReadReported: boolean;
    cacheWriteReported: boolean;
    reasoningReported: boolean;
    sawUsage: boolean;
    /**
     * Per-request tool-call id assignment.
     *
     * The request side and the stream side must hand the service the same id for
     * the same call, and truncation alone cannot guarantee that across a
     * multi-call response. Shared by reference so both halves of one turn agree.
     */
    toolCallIds: ToolCallIdNormalizer;
    /**
     * Session this turn belongs to, when the caller stated one.
     *
     * Carried so usage can be filed under the right conversation at close time,
     * even if the caller does not pass the session again.
     */
    sessionId: string | undefined;
    /**
     * Whether this turn is the side-channel request that titles a session.
     *
     * Such a request runs under the session's identity but is a DIFFERENT
     * conversation, so its usage must not be filed under the session: the
     * rolling cache ratio would then describe a prompt the session never sent.
     */
    sideChannel: boolean;
    /** Actual pooled account behind this response, retained through terminal events. */
    accountId?: string;
    /** Bounded guard evidence; never includes the tool argument payload. */
    toolGuard?: NonNullable<KimiCodeRequestDiagnostic['toolGuard']>;
}
export declare function createStreamState(wire: KimiCodeWire, sessionId?: string, sideChannel?: boolean): KimiCodeStreamState;
/** Feed one SSE `data:` payload from `/chat/completions`. */
export declare function processOpenAIStreamLine(line: string, state: KimiCodeStreamState): StreamChunk[];
/** Feed one SSE `data:` payload from `/v1/messages`. */
export declare function processAnthropicStreamLine(line: string, state: KimiCodeStreamState): StreamChunk[];
/**
 * The prefix-breaking inputs of the previous request, kept so a cache miss can
 * be attributed to the change that caused it rather than guessed at.
 *
 * kimi-code's own agent tracks exactly this pair (its `systemPromptHash` /
 * `toolsHash` telemetry) for the same reason: a bare hit ratio cannot say
 * *why* a turn went cold, but a diff of the stability inputs can.
 */
export interface PrefixStabilitySnapshot {
    systemPromptHash: string | null;
    toolsHash: string | null;
    cacheKey: string | null;
}
/**
 * Which stability input changed relative to the previous request, if any.
 *
 * `'stable'` means the prefix should have held; a miss then points at the
 * service or at content below the head. Anything else names the input that
 * broke the prefix. `'cold-key'` means no cache key was sent, so the request
 * could not be routed to the warm entry at all.
 */
export type PrefixDriftCause = 'first-request' | 'stable' | 'system-prompt' | 'tools' | 'cache-key' | 'cold-key' | 'image-offload';
/**
 * The prefix-breaking inputs of one request, hashed.
 *
 * Two requests that share these hashes address the same cached prefix, so the
 * hashes are also what groups requests that must not start a cold prefix at
 * the same time. Exposed for that reason; the values are the same ones
 * {@link trackPrefixStability} diffs.
 */
export interface PrefixFingerprints {
    /** Hash of the system prompt, or null when the request carries none. */
    readonly systemPromptHash: string | null;
    /** Hash of the tool list, or null when the request carries no tools. */
    readonly toolsHash: string | null;
    /** Hash of leading workspace-static bootstrap reminders (Tiers 1–3), when present. */
    readonly staticPrefixHash?: string | null;
}
/**
 * Hash the prefix-breaking inputs of one request.
 *
 * @param options - The request about to be built.
 * @returns The hashes of its system prompt, tool list, and optional static bootstrap prefix.
 */
export declare function prefixFingerprints(options: GenerateOptions): PrefixFingerprints;
/**
 * Fingerprint the current request's stability inputs and diff them against the
 * last request. Called once per request build; the result is read back when the
 * stream reports usage so a low-or-zero cache read can be explained.
 */
export declare function trackPrefixStability(options: GenerateOptions): PrefixDriftCause;
/**
 * Record the cause computed for one in-flight request.
 *
 * The options are optional and only used to recognise a side-channel request:
 * a title request carries its own prefix, so attributing it to the session
 * would blame the session's next cache miss on the title request's system
 * prompt or on its (absent) tool list.
 */
export declare function recordDriftCause(cause: PrefixDriftCause, sessionId?: string, options?: GenerateOptions): void;
/**
 * The cause attributed to the most recent request of one session.
 *
 * `undefined` for a session that has not made a request, rather than a default
 * value: an absent attribution and an unattributed first request are different
 * facts, and the caller can only tell them apart if absence is expressible.
 */
export declare function getLastDriftCause(sessionId?: string): PrefixDriftCause | undefined;
/**
 * What one session's last request carried of images.
 */
export interface KimiCodeSessionImageBudgetStats {
    /** Base64 image bytes the most recent request carried. */
    requestImageBytes: number;
    /** Image occurrences the most recent request replaced with a placeholder. */
    droppedImages: number;
    /** Every image identity this session has dropped so far. */
    droppedKeys: string[];
}
/**
 * The image identities this session has already dropped.
 *
 * `durableDropped` seeds the memory the first time a session is asked about,
 * so a session that ran before the restart keeps the omissions it made: the
 * budget is sticky, and a picture that was given back must stay given back.
 */
export declare function getSessionDroppedImageKeys(sessionId?: string, durableDropped?: readonly string[]): ReadonlySet<string>;
/**
 * Note that the request being built has dropped images, before its body is built.
 *
 * The drift attribution reads this back when the prefix is fingerprinted, so
 * the order of the two does not matter: a request that drops an image is
 * attributed to the offload whether the body was built before or after the
 * drop was recorded.
 */
export declare function markPendingImageOffload(sessionId: string | undefined, newlyDroppedCount: number): void;
/**
 * Record what one request's image budget did.
 *
 * The dropped identities are kept for the whole session: the budget is sticky,
 * so an image given back stays given back, and the next turn has to know
 * which ones those are.
 */
export declare function recordSessionImageBudget(sessionId: string | undefined, input: {
    allDroppedKeys: Iterable<string>;
    newlyDroppedCount: number;
    requestImageBytes: number;
    droppedImages: number;
}, options?: GenerateOptions): void;
/**
 * What one session's last request carried of images, when it is known.
 *
 * `undefined` for a session that has not sent a request, rather than a zeroed
 * answer: "no request yet" and "a request that carried no images" are
 * different facts.
 */
export declare function getSessionImageBudgetStats(sessionId?: string): KimiCodeSessionImageBudgetStats | undefined;
/**
 * One request whose disabled-thinking level had to be raised.
 *
 * The service answers HTTP 400 for "thinking off" on a model that cannot stop
 * reasoning, and the user's real intent there is "spend less", not "fail the
 * turn" — so the latch lifts the level to the model's own default (see
 * coerceThinkingEffort). Lifting it silently would spend more quota than was
 * asked for with nothing saying why, which is why the lift is both RECORDED here
 * (so a caller can read it back per session, the way the drift cause is read
 * back) and ANNOUNCED on the process warning channel.
 */
export interface KimiCodeThinkingCoercion {
    /** Model whose declaration forbade the requested level. */
    model: string;
    /** Wire the request was built for, since the gate runs for both. */
    wire: KimiCodeWire;
    /** The level that could not be sent. Only 'none' is ever lifted. */
    from: 'none';
    /** The level actually sent; undefined means "no level at all". */
    to: KimiCodeReasoningEffort | undefined;
}
/**
 * Record one lift, and make it visible.
 *
 * `process.emitWarning` rather than a thrown error or a silently swallowed
 * value: the request must still go out (that is the whole point of the lift),
 * but a diagnostic that reaches stderr with a stable code is what keeps it from
 * being invisible. It is emitted once per turn, and only for a model that
 * actually declares thinking-only, so a deployment that never asks for 'none'
 * never sees one.
 */
export declare function recordThinkingCoercion(coercion: KimiCodeThinkingCoercion, sessionId?: string): void;
/**
 * The lift recorded for one session, if any.
 *
 * `undefined` for a session that never asked for a disabled level, rather than a
 * default value: "no lift happened" and "a lift happened to the same value" are
 * different facts and only the absent case can say the first.
 */
export declare function getLastThinkingCoercion(sessionId?: string): KimiCodeThinkingCoercion | undefined;
/**
 * Response headers that split a cache write across its two TTL tiers.
 *
 * The service states the write TOTAL in 'usage' and the per-tier split only in
 * these headers, so the split has to be read off the HTTP response — there is no
 * body field for it. Both are decimal integers; a missing or non-numeric value
 * means the header said nothing, which is recorded as 0 rather than guessed at
 * (see KimiCodeCacheStatsDto.cacheWrite5mTokens: an absent header is silence,
 * not a claim that nothing was written to that tier).
 */
export declare const CACHE_WRITE_5M_HEADER = "Msh-Usage-Cache-Write-Tokens-5m";
export declare const CACHE_WRITE_1H_HEADER = "Msh-Usage-Cache-Write-Tokens-1h";
/** The two tier counts one response's headers state. */
export declare function cacheWriteTiers(headers: Headers): {
    write5m: number;
    write1h: number;
};
/**
 * File one response's tier counts on the stream state that will close it.
 *
 * Called by the adapter on the Response itself, which is the only place the
 * headers exist; the totals are then filed with the rest of the usage when the
 * stream closes, so one turn's numbers stay one turn's numbers.
 */
export declare function applyCacheWriteTiers(state: KimiCodeStreamState, headers: Headers): void;
/**
 * Rolling per-process view of how well the prefix cache is working.
 *
 * Kimi's cache is automatic and content-hash based, so the only way to know
 * whether a session is actually benefiting is to watch the read ratio. It is a
 * diagnostic: nothing here changes a request.
 */
export interface KimiCodeCacheStats {
    /** Requests that reported usage. */
    requests: number;
    /** Prompt tokens that were served from cache. */
    cachedTokens: number;
    /** Prompt tokens that had to be processed fresh. */
    freshTokens: number;
    /** Output tokens, which reasoning is billed against. */
    outputTokens: number;
    /**
     * Prompt tokens the provider counted as cache writes.
     *
     * Reported by both wires this line speaks: `cache_creation_input_tokens` on
     * the Anthropic surface and `prompt_tokens_details.cache_write_tokens` on
     * chat-completions. Never derived from the read count — a write is a
     * different billed event.
     */
    cacheWriteTokens: number;
    /** Share of the writes above the service attributed to the 5m tier (headers). */
    cacheWrite5mTokens: number;
    /** Share of the writes above the service attributed to the 1h tier (headers). */
    cacheWrite1hTokens: number;
    /**
     * Whether ANY request behind these totals stated a cache-write count.
     *
     * A live probe of both wires this line speaks found the write field absent
     * rather than zero on chat-completions (`prompt_tokens_details` carries
     * `cached_tokens` and nothing else), while the Anthropic surface states
     * `cache_creation_input_tokens: 0` explicitly. So a zero total means one of
     * two different things and only this flag tells them apart: "the service
     * reported zero writes" versus "the service never answered". Rendering the
     * second as 0 turns silence into a measurement — exactly what a cost card
     * must not do.
     */
    cacheWriteReported: boolean;
}
/** Record one request's usage into its own session's totals. */
export declare function recordCacheStats(state: KimiCodeStreamState, sessionId?: string, accountId?: string): void;
/**
 * Totals for one account's share of a session, one whole session, or every
 * tracked session.
 *
 * The three cases are not a convenience: each answers a different question a
 * caller actually has. Naming an account answers "is this account's cache
 * warm", naming only a session answers "how is this conversation doing
 * overall", and naming neither answers "how is this install doing". Summing
 * the per-scope entries rather than keeping a second running total means the
 * aggregate can never drift out of step with the parts it summarises.
 */
export declare function getCacheStats(sessionId?: string, accountId?: string): KimiCodeCacheStats & {
    hitRatio: number | null;
};
/** Forget one session's numbers, or all of them. Test seam and session teardown. */
export declare function resetCacheStats(sessionId?: string): void;
/** Flush every open block, then emit usage and the terminal finish. */
export declare function closeStream(state: KimiCodeStreamState, accountId?: string): StreamChunk[];
/** Model families whose stream never carried a terminal event. */
export declare function assertStreamComplete(state: KimiCodeStreamState): void;
//# sourceMappingURL=mapper.d.ts.map