/**
 * Provider-wire mapping for the MiniMax Code subscription.
 *
 * The subscription speaks Anthropic Messages, so this file builds a
 * \`/messages\` body and normalizes the SSE stream back into DSH's block/delta
 * vocabulary.
 *
 * WHAT IS REUSED, AND WHAT IS NOT
 *
 * The generic halves of this problem already exist beside it in
 * \`../kimi-code/mapper.ts\` and are imported rather than reimplemented: durable
 * image resolution, the image budget that drops the oldest attachments first,
 * JSON-Schema cleanup for tool parameters. None of those is provider-specific,
 * and having one implementation is what keeps the two lines from drifting.
 *
 * The serialized-body guard is deliberately NOT in that shared list. It looks
 * generic and is not: the byte ceiling it enforces is a property of the upstream
 * gateway, so Kimi's 2 MB figure was Kimi's and had no standing here. It was
 * imported anyway, and the cost was a local refusal on conversations this route
 * would have served. The shape of the check is shared; the number is per-route,
 * and \`maxMessageBodyBytes\` in ./types.ts is where the number lives.
 *
 * The provider-specific halves are written here:
 *
 * - the thinking control. The subscription's own model table names its thinking
 *   vocabulary (M2.7 always on with no level, M3 a two-state switch, M3.1 forced
 *   on with a level), which is not Kimi's low/high/max ladder; and
 * - every diagnostic string, because an error a user reads must name the service
 *   they are actually talking to.
 *
 * WHAT IS MEASURED AND WHAT IS INFERRED
 *
 * Measured (brief sections 2.1 and 2.3): the endpoint, the URL shape
 * \`<base>/mavis/api/v1/llm/v1/messages\`, the bearer header, the Anthropic
 * protocol revision, the request body \`{model, max_tokens, messages}\` answering
 * 200, and the four usage counters in the response.
 *
 * Since answered by MiniMax's own "Model Invocation" page, not inferred: thinking
 * is on by default and needs no configuration, and the only documented control on
 * the Anthropic-compatible surface is a top-level `output_config.effort` accepting
 * low, medium, high, xhigh and max. There is no `thinking` object and no
 * `budget_tokens` on this endpoint. See `outputConfigFor`.
 *
 * PROMPT CACHING IS ON BY DEFAULT, AND IT IS THE REQUEST THAT TURNS IT ON
 *
 * MiniMax documents two caching mechanisms, and they are not interchangeable:
 *
 * - an AUTOMATIC cache on its native API, which needs no marker at all; and
 * - an EXPLICIT cache on its Anthropic-compatible API, where the
 *   `cache_control` breakpoints are what create the cache at all
 *   (`tools` -> `system` -> `messages`, at most MAX_CACHE_BREAKPOINTS per
 *   request, per the "Explicit Prompt Caching (Anthropic API)" page of the
 *   MiniMax docs).
 *
 * This line speaks the Anthropic dialect, so the explicit mechanism is the one
 * that applies: a request with no breakpoint gets no `cache_read_input_tokens`
 * back no matter how identical its bytes are turn over turn, which is exactly
 * why this route showed no cache hits before the markers went in.
 *
 * The shape is the Claude line's (claude/mapper.ts, section 7), because the
 * wire vocabulary is the same and that shape is the one MiniMax's
 * explicit-caching page documents: breakpoints on the LAST system block, the
 * last block of the LAST user message, and the last tool. The first requires
 * `system` to go out as a block array rather than the plain string this line
 * was first measured with, so the array form is used only while caching is on -
 * a caller that opts out (MinimaxRequestOptions.cacheControl === false) gets
 * the original string body byte-for-byte.
 */
import { type ContentBlock, type OutboundContentBlock, type GenerateOptions, type StreamChunk } from '../common/llm-compat.ts';
import { estimatedInputTokens } from '../common/prompt-estimate.ts';
import { offloadOldestRequestImages, resolveRequestImages, type AttachmentImageReader, type ResolvedRequestImages } from '../common/request-images.ts';
import { offloadOldestRequestVideos, requestHasVideo, resolveRequestVideos, type AttachmentVideoReader, type ResolvedRequestVideos } from '../common/video-request.ts';
export { offloadOldestRequestVideos, requestHasVideo, resolveRequestVideos, type AttachmentVideoReader, type ResolvedRequestVideos, };
import { ANTHROPIC_VERSION, DEFAULT_MAX_MESSAGE_BODY_BYTES, DEFAULT_MAX_REQUEST_IMAGE_BYTES, MAX_REQUEST_VIDEO_BYTES, maxMessageBodyBytes, maxRequestImageBytes } from './types.ts';
export { DEFAULT_MAX_MESSAGE_BODY_BYTES, DEFAULT_MAX_REQUEST_IMAGE_BYTES, MAX_REQUEST_VIDEO_BYTES, estimatedInputTokens, maxMessageBodyBytes, maxRequestImageBytes, offloadOldestRequestImages, resolveRequestImages, };
export type { AttachmentImageReader, ResolvedRequestImages };
/** Anthropic content blocks are plain JSON objects on the wire. */
type AnthropicBlock = Record<string, unknown>;
/** Provenance scope for safe thinking replay. */
export interface MinimaxReplayScope {
    route: string;
    model: string;
    authOwner: string;
    provider?: string;
}
/**
 * The rule a tool-enabled session must follow before it calls a tool.
 *
 * The official agent states it in the system prompt of every session that has
 * tools: a non-trivial tool step starts with a user-visible assistant text
 * block. Thinking does not count - a model that reasons and then calls the tool
 * without saying anything has produced a step the user cannot see, and the
 * official agent asks for that preamble explicitly.
 *
 * It is appended to the assembled system text rather than replacing it: the
 * caller's own prompt keeps its place at the head (which is the cached prefix),
 * and this rule lands after it.
 */
export declare const TOOL_CALL_PREAMBLE_REMINDER = "For any non-trivial tool-call step, you MUST first send a non-empty, user-visible assistant text block. Thinking or reasoning content does not count as the preamble.";
/**
 * The `thinking` object one request carries, and the only thing that decides
 * WHICH CHANNEL the reasoning comes back in.
 *
 * The official "Model Invocation" page says thinking is on by default and needs
 * no configuration, and that the depth field is a top-level
 * `output_config.effort`. Both are true - and they were read as "the request
 * never carries a `thinking` key". Measured on this subscription endpoint on
 * 2026-10-20 (`scripts/probe-minimax-thinking-channels.probe.ts`):
 *
 * | request | response block | where the reasoning lands |
 * | --- | --- | --- |
 * | no `thinking` field | `content_block.type = "text"` | **in the answer text** |
 * | `thinking: { type: 'adaptive' }` | `content_block.type = "thinking"` | **in a thinking block** |
 *
 * The same model, the same prompt, the same reasoning - but without the object
 * the service streams it as ordinary assistant text, so the model visibly
 * thinks out loud inside the answer. That also means the harness never sees a
 * reasoning block, and the interleaved-thinking replay has nothing to replay.
 *
 * M3.1 needs no object: measured, a forced-on model answers in the thinking
 * channel either way, which is why the upstream managed path deletes the
 * `thinking` key for forced-on models and keeps it for switchable ones.
 *
 * The off state is the same object with `disabled`, which is what the upstream
 * managed path sends and what this endpoint measured as thinking off (10 output
 * tokens, no thinking block).
 *
 * @returns the value for `thinking`, or undefined when the request should
 *   carry no thinking object at all.
 */
export declare function thinkingFieldFor(modelId: string, requestedEffort: string | undefined | null): {
    type: 'adaptive' | 'disabled';
} | undefined;
/**
 * The depth level one request carries, as `output_config`.
 *
 * The level belongs at the TOP level - `output_config.effort` - and accepts
 * low, medium, high, xhigh and max. There is no `default` member: the page
 * says omitting the field means max, so the old local `default` spelling never
 * reached the wire. This line no longer leans on that either: every model that
 * has levels states its default as NULL, so a request that asks for nothing
 * resolves to no `output_config` at all - which is what the official agent
 * sends when the conversation picked no level.
 *
 * The level is the DEPTH, not the channel: measured, low and max differ by
 * about 3x thinking and 4x latency, and it composes with the `thinking` object.
 *
 * @returns the value for `output_config`, or undefined when the request should
 *   carry no thinking control at all - which is the case for an unset, empty or
 *   unknown level.
 */
export declare function outputConfigFor(modelId: string, requestedEffort: string | undefined | null): Record<string, unknown> | undefined;
/**
 * Smallest output cap this line will send for a model whose thinking cannot be
 * turned off.
 *
 * Such a model spends its cap on reasoning before it emits any text, so a caller
 * that wants only a few words can be capped below the reasoning floor and get an
 * empty answer. Measured on the M3.1 forced-thinking path with a session-title
 * prompt: \`max_tokens: 64\` returns \`stop_reason: "max_tokens"\` with one thinking
 * block and no text; \`max_tokens: 512\` returns \`stop_reason: "end_turn"\` with the
 * title after ~53 output tokens.
 *
 * The floor only ever RAISES a cap smaller than this line's forced thinking needs,
 * so a caller that states a larger cap keeps it - the catalog's "preserving
 * explicit caller maxTokens" contract stays intact. It never raises past what
 * the catalog says the model can emit either: a floor the wire would reject is
 * not a floor.
 */
export declare const MINIMAX_FORCED_THINKING_FLOOR_TOKENS = 512;
/**
 * Raise a cap that is too small for this line's forced thinking.
 *
 * Left alone: a model that can disable thinking (its caller may have asked for
 * thinking off on purpose, and raising the cap would not enable it but a caller
 * reading the number back would be misled), and an absent cap (the caller stated
 * none, so \`maxOutputTokensFor\` owns the ceiling).
 *
 * @param modelId - the routed model id.
 * @param requested - the caller's cap, undefined when it stated none.
 * @returns the cap to request, raised only when that is the difference between an
 * empty truncated answer and a usable one.
 */
export declare function floorForcedThinkingTokens(modelId: string, requested: number | undefined): number | undefined;
/** Output cap one request asks for, tracked against the model's declared ceiling. */
export declare function maxOutputTokensFor(modelId: string, contextWindow?: number): number;
/** Reduce a requested cap so prompt plus output still fit the window. */
export declare function clampOutputToContext(requested: number, contextWindow: number, estimatedInputTokens?: number): number;
/**
 * Breakpoint budget the wire enforces.
 *
 * MiniMax's explicit-caching page caps a request at four `cache_control`
 * markers, the same number Anthropic allows (claude/mapper.ts). This module
 * marks at most three (see the module doc), so the budget is never the binding
 * constraint - the constant exists so a test can assert that against the REAL
 * number rather than a magic three.
 */
export declare const MAX_CACHE_BREAKPOINTS = 4;
/**
 * How many cache_control markers one built body carries.
 *
 * Walks the finished body rather than counting calls to the marker: the number
 * the wire enforces is the number of markers IN THE BYTES, so a test that
 * counts its own marking calls could pass while the body carried a fourth
 * breakpoint from somewhere else. Used by the tests only.
 */
export declare function countMinimaxCacheBreakpoints(body: unknown): number;
/** Options for one built request that are not part of the conversation itself. */
export interface MinimaxRequestOptions {
    /**
     * Emit prompt-cache breakpoints. Default TRUE: caching is what a caller that
     * states nothing gets (see the module doc). Pass false only to opt out.
     *
     * When on, breakpoints go on the last system block, the last block of the
     * last user message, and the last tool - at most
     * {@link MAX_CACHE_BREAKPOINTS} in total, and `system` goes out as a block
     * array because a plain string cannot carry a marker.
     */
    cacheControl?: boolean;
    /** Videos read for this request; absent means none were resolved. */
    videos?: ResolvedRequestVideos;
    /**
     * Whether the selected model declares video input.
     *
     * Only M3 and M3.1 do. When false a clip degrades to a text placeholder
     * rather than being dropped, so the model asks for a description instead of
     * answering as though the message were empty.
     */
    videoAccepted?: boolean;
    /** Nonsecret hash of the adapter-selected auth owner, required to scope replay. */
    authOwner?: string;
    /** Route identity for replay scoping; defaults to PROVIDER_ID. */
    route?: string;
}
/** Build one Anthropic Messages body for this subscription. */
export declare function buildMinimaxRequest(options: GenerateOptions, images?: ResolvedRequestImages, request?: MinimaxRequestOptions): Record<string, unknown>;
/**
 * Reject a request past this route's byte ceiling, before spending the connection.
 *
 * The ceiling is this route's own (`maxMessageBodyBytes`), NOT Kimi Code's 2 MB
 * figure: that number belongs to Kimi's gateway, was imported here on the
 * "same family of endpoints" assumption, and refused locally conversations
 * MiniMax would have served. See `types.ts` for the full derivation. The
 * consequence that matters: this guard must never be the reason an ordinary
 * turn fails, so it sits far above any real conversation and fires only on a
 * runaway one.
 *
 * @returns the serialized body, so the caller about to send it does not serialize
 * a multi-megabyte string a second time.
 */
export declare function assertRequestBodyFits(body: Record<string, unknown>, limit?: number): string;
/** One tool call accumulating across content-block deltas. */
interface PendingToolCall {
    blockIndex: number;
    id: string;
    name: string;
    arguments: string;
}
/** Stream accumulator for one Messages response. */
/** Native blocks the service issued for this turn, kept for exact replay. */
export interface MinimaxStreamState {
    provenance?: MinimaxReplayScope;
    /** Native blocks by DSH block index (null if text/tool-call that has no native thinking). */
    replayBlocks: (AnthropicBlock | null)[];
    /** Wire content index -> pending thinking block info. */
    pendingThinking: Map<number, {
        dshIndex: number;
        kind: 'thinking' | 'redacted_thinking';
        text: string;
        signature: string;
        data?: string;
    }>;
    blocks: OutboundContentBlock[];
    current: {
        index: number;
        type: 'text' | 'reasoning';
        text: string;
    } | null;
    /** wire content-block index -> accumulating call. */
    toolCalls: Map<number, PendingToolCall>;
    /** wire content-block index -> our block index. */
    contentIndexes: Map<number, number>;
    hasContent: boolean;
    hasToolCall: boolean;
    finishReason: string | null;
    /**
     * The wire `error` object of an in-band `error` event, recorded just before
     * the mapper throws on it. The mapper cannot tell whether anything has reached
     * the caller yet; the adapter can, and reclassifies a transient one from this
     * while nothing has.
     */
    streamError?: Record<string, unknown>;
    /**
     * The model id the service says it ANSWERED with, from
     * `message_start.message.model`.
     *
     * Optional and one-way: a stream whose header omits the field simply leaves it
     * undefined, and nothing here decides anything from it — the adapter compares it
     * with the id the request carried. It is recorded rather than judged because the
     * mapper cannot know what was asked for; see the adapter's check for why the
     * comparison is the whole point of this route (this endpoint does not refuse an
     * id it cannot route, it substitutes one).
     */
    answeredModel?: string;
    done: boolean;
    finished: boolean;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    sawUsage: boolean;
    /**
     * The request's tool schemas by tool name, used to repair a streamed tool
     * call's arguments against the schema the model was given.
     */
    toolSchemas?: ReadonlyMap<string, unknown>;
}
export interface MinimaxStreamStateOptions {
    model?: string;
    authOwner?: string;
    route?: string;
    provider?: string;
    /**
     * The request's tools, so a streamed tool call can be repaired against the
     * schema the model was given.
     */
    tools?: ReadonlyArray<{
        name: string;
        parameters?: unknown;
    }>;
}
export declare function createStreamState(options?: MinimaxStreamStateOptions): MinimaxStreamState;
/**
 * The phrase this line stamps on the failure it reports for a turn that ended
 * without an answer or a tool call.
 *
 * Exported so a host-side hook can recognise that failure by construction,
 * instead of copying the sentence. Only the phrase is matched, never the whole
 * message: the rest of it carries diagnostics that may change.
 */
export declare const NO_ANSWER_PHRASE = "ended the turn without an answer or a tool call";
/** Flush every open block, then emit usage and the terminal finish. */
export declare function closeMinimaxStream(state: MinimaxStreamState): StreamChunk[];
/** Raise when a stream ended without the terminal event the protocol promises. */
export declare function assertStreamComplete(state: MinimaxStreamState): void;
/** Feed one SSE line from the Messages endpoint. */
export declare function processMinimaxStreamLine(line: string, state: MinimaxStreamState): StreamChunk[];
/** Whether one chunk stream carried any assistant content at all. */
export declare function streamHasContent(state: MinimaxStreamState): boolean;
export { ANTHROPIC_VERSION, type ContentBlock };
//# sourceMappingURL=mapper.d.ts.map