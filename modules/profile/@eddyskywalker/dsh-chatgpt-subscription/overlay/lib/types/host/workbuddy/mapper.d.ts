/**
 * Wire mapping for the WorkBuddy / CodeBuddy subscription chat endpoint.
 *
 * The endpoint is OpenAI Chat Completions shaped, but with three measured
 * deviations from the OpenAI default that this module exists to absorb:
 *
 * 1. **Stream only.** `stream: false` answers 400 `code 11101`. The request
 *    builder therefore always sends `stream: true`, and there is no
 *    non-streaming code path to keep in sync.
 * 2. **A leading system message is mandatory on the international backend.**
 *    A request whose first message is a user turn answers 400 `code 11128`
 *    ("first message is not system prompt"). {@link buildChatRequest} injects
 *    one when the caller supplied none, so a hand-built one-shot request cannot
 *    trip this. Note that the same code is also the gateway's channel-verification
 *    refusal (`msg: "conversation id missing"`), which the conversation header
 *    group this route sends is what satisfies — see `conversationHeaders` in
 *    `client.ts`. A history that is already correct can still answer 11128 for
 *    that second reason, so the code alone does not implicate the messages.
 * 3. **Reasoning rides `delta.reasoning_content`,** not OpenAI's
 *    `reasoning_summary`, and is emitted as its own DSH reasoning block.
 */
import { type OutboundContentBlock, type GenerateOptions, type StreamChunk } from '../common/llm-compat.ts';
import { MAX_REQUEST_IMAGE_BYTES, NO_RESOLVED_IMAGES, SUPPORTED_IMAGE_MEDIA_TYPES, attachmentLabel, imageBlockToInline, offloadOldestRequestImages, requestImageTargetOrOriginal, resolveRequestImages, unavailableImageText, type AttachmentImageReader, type ResolvedRequestImage, type ResolvedRequestImages } from '../common/request-images.ts';
import { stripMetaSchema } from '../common/tool-schema.ts';
export declare function sanitizeText(text: string): string;
/**
 * The system prompt every request must open with.
 *
 * The international backend rejects a request whose first message is not a
 * system turn, so this stands in when the caller supplies no prompt at all. It
 * is deliberately neutral: it must not change model behaviour beyond satisfying
 * the shape check.
 */
declare const IMPLICIT_SYSTEM_PROMPT = "You are a helpful assistant.";
/**
 * The image seam is the SHARED kernel's, not this route's own.
 *
 * The old copy here carried a private 12 MB budget while the shared kernel
 * bounds a request at {@link MAX_REQUEST_IMAGE_BYTES} (1.5 MB), and the adapter
 * answered no `imageRequestTarget` at all — so the harness downscaled for a
 * ceiling this mapper never applied, and the body could still exceed the one
 * the kernel had already paid for. Re-exporting the kernel here keeps the
 * projection, the budget and the target a single number.
 *
 * What stays route-specific is only what the WIRE shape needs ({@link
 * MAX_REQUEST_IMAGE_BYTES} is imported for the doc link and the tests that pin
 * it): the chat and Messages builders both consume the same resolution.
 */
export { MAX_REQUEST_IMAGE_BYTES, NO_RESOLVED_IMAGES, SUPPORTED_IMAGE_MEDIA_TYPES, attachmentLabel, imageBlockToInline, offloadOldestRequestImages, requestImageTargetOrOriginal, resolveRequestImages, unavailableImageText, stripMetaSchema, };
export type { AttachmentImageReader, ResolvedRequestImage, ResolvedRequestImages };
/**
 * Build one `/v2/chat/completions` body.
 *
 * Always `stream: true`: the endpoint rejects a non-streaming request outright
 * (400 `code 11101`), so there is no second shape to produce.
 */
export declare function buildChatRequest(options: GenerateOptions, images?: ResolvedRequestImages): Record<string, unknown>;
interface PendingToolCall {
    blockIndex: number;
    id: string;
    name: string;
    arguments: string;
    started: boolean;
}
export interface WorkBuddyStreamState {
    blocks: OutboundContentBlock[];
    current: {
        index: number;
        type: 'text' | 'reasoning';
        text: string;
    } | null;
    /** wire tool index -> accumulating call. */
    toolCalls: Map<number, PendingToolCall>;
    hasContent: boolean;
    hasToolCall: boolean;
    finishReason: string | null;
    /** The `[DONE]` sentinel arrived. */
    done: boolean;
    /** Terminal chunks were already emitted. */
    finished: boolean;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    sawUsage: boolean;
    /**
     * Text held back while it may still turn into a printed tool call.
     *
     * `holding` is set once a `<` that could open a call region was seen; the
     * buffer then grows until the region closes (or the cap is hit), and is
     * resolved into prose or calls exactly once.
     */
    printed: {
        pending: string;
        holding: boolean;
    };
}
export declare function createStreamState(): WorkBuddyStreamState;
/** Feed one SSE line from `/v2/chat/completions`. */
export declare function processStreamLine(line: string, state: WorkBuddyStreamState): StreamChunk[];
/** Flush every open block, then emit usage and the terminal finish. */
export declare function closeStream(state: WorkBuddyStreamState): StreamChunk[];
/**
 * A stream that ends without a terminal event is truncated, not complete.
 *
 * The endpoint always terminates with either `finish_reason` or `[DONE]`, so
 * their absence means the connection dropped mid-answer and the partial text
 * must not be presented as a finished reply.
 */
export declare function assertStreamComplete(state: WorkBuddyStreamState): void;
/** Whether one 11128 body is the channel refusal a system move can repair. */
export declare function isChannelRefusal11128(detail: string): boolean;
/**
 * What a chat's system prompt is known by.
 *
 * The key is the system TEXT, not the conversation: one agent refused once must
 * not pay the refusal again on its next conversation, which is a different
 * message list with the same opening. A body whose system text is already the
 * neutral default has nothing to move, so it keys as the empty string.
 */
export declare function chatSystemKey(body: unknown): string;
/**
 * Move a chat's system prompt into the first user turn, in INSTRUCTIONS tags,
 * and leave the neutral default in the leading system position.
 *
 * A system message LATER in the history becomes a user message where it stands:
 * the gateway refuses those too, and the position is meaningful to the model, so
 * it is rewritten rather than lifted out and merged. String content is prefixed
 * with the tagged text and a blank line; block content gets one extra leading
 * text part, which is what keeps images and tool parts exactly where they were.
 *
 * Returns the new body as JSON, or NULL when there is nothing to move — a caller
 * that gets null must not retry, because the second request would be the first
 * one again.
 */
export declare function relocateSystemToInstructions(body: unknown): string | null;
/**
 * The id one USER SEND is known by, for the request-id header family.
 *
 * Derived from the harness history rather than from a clock or a counter: every
 * tool step of one send appends to the history AFTER the user's own last
 * message, so the same key is computed for all of them, and the user's next
 * message is what changes it. Tool-result turns are skipped because they are the
 * harness answering the model, not the user speaking — including them would give
 * each tool step its own id, which is the behaviour this exists to prevent.
 *
 * Empty when there is no user turn to name, which the caller reads as "make a
 * fresh id for this request" (config probes, compactions, and one-shot calls).
 */
export declare function userTurnKey(options: GenerateOptions): string;
/**
 * `anthropic-version` the Messages surface requires.
 *
 * Sent for every Messages request: without it the endpoint answers 400 rather
 * than falling back to a default, so it is a protocol requirement and not a
 * feature negotiation.
 */
export declare const ANTHROPIC_VERSION = "2023-06-01";
/**
 * Thinking control the Messages surface takes.
 *
 * Not the chat endpoint's `reasoning_effort`: Messages asks for thinking
 * (`thinking.type: 'adaptive'`) and expresses the LEVEL in
 * `output_config.effort`. Sending the chat spelling here is what made an
 * effort pick do nothing, and 'max' is a legal level of this ladder, so it is
 * carried verbatim rather than filtered through the chat ladder.
 */
export declare const MESSAGES_THINKING_FIELD = "thinking";
export declare const MESSAGES_EFFORT_FIELD = "output_config";
export interface MessagesRequestOptions {
    /** Durable user images resolved for this request. */
    images?: ResolvedRequestImages;
    /** Effort ladder the gateway catalog declares for this model; empty = no thinking. */
    efforts?: readonly string[];
    /** Effort the caller picked, carried verbatim (no chat-ladder filtering). */
    effort?: string;
    /** Output cap to use when the caller names none. */
    defaultMaxTokens?: number;
}
/**
 * Build one `/v1/messages` body.
 *
 * `stream: true` is mandatory: the adapter reads every response as SSE, and a
 * non-streaming answer is one JSON document with no `data:` lines, no
 * `message_stop` and no `stop_reason`.
 *
 * The system prompt travels as the top-level `system` string — the surface has
 * a field for it, so the chat endpoint's "the first message must be a system
 * turn" requirement does not exist here and no relocation is ever needed.
 */
export declare function buildMessagesRequest(options: GenerateOptions, request?: MessagesRequestOptions): Record<string, unknown>;
interface MessagesTextBlock {
    index: number;
    kind: 'text' | 'reasoning';
    text: string;
}
interface MessagesToolCall {
    index: number;
    id: string;
    name: string;
    arguments: string;
}
export interface MessagesStreamState {
    blocks: OutboundContentBlock[];
    /** wire content index -> open text or reasoning block. */
    open: Map<number, MessagesTextBlock>;
    /** wire content index -> accumulating tool call. */
    toolCalls: Map<number, MessagesToolCall>;
    hasContent: boolean;
    hasToolCall: boolean;
    finishReason: string | null;
    sawMessageStart: boolean;
    sawMessageStop: boolean;
    sawUsage: boolean;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    finished: boolean;
}
export declare function createMessagesStreamState(): MessagesStreamState;
/** Flush every open block, then emit usage and the terminal finish. */
export declare function closeMessagesStream(state: MessagesStreamState): StreamChunk[];
/** A stream that ends without `message_stop` is truncated, not complete. */
export declare function assertMessagesStreamComplete(state: MessagesStreamState): void;
/**
 * Feed one SSE line from `/v1/messages`.
 *
 * Both fragments of one event arrive as two lines (`event:` then `data:`), so
 * the parser keys on `data:` alone and ignores the event name: the JSON payload
 * carries its own `type`, which is the same discriminator and cannot disagree
 * with the label above it.
 */
export declare function processMessagesStreamLine(line: string, state: MessagesStreamState): StreamChunk[];
export { IMPLICIT_SYSTEM_PROMPT };
//# sourceMappingURL=mapper.d.ts.map