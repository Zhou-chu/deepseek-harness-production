/**
 * Cline Pass wire mapping: the harness conversation in, an OpenAI-compatible
 * `chat/completions` body out; decoded SSE frames in, harness stream chunks out.
 *
 * The request order rules matter more than they look: an assistant message
 * carrying `tool_calls` must be followed immediately by one `tool` message per
 * call id, or a validating gateway rejects the whole request with "insufficient
 * tool messages following tool_calls message". Everything that would otherwise
 * land inside that run is held back until the group closes.
 *
 * @module dsh-chatgpt-subscription/cline-pass-mapper
 */
import { type StreamChunk, type TokenUsage } from '@deepseek-ai/dsh-llm';
import { type GenerateOptions, type Message } from '../common/llm-compat.ts';
import { type ResolvedRequestImages } from '../common/request-images.ts';
/** One OpenAI wire message. */
export interface ClinePassWireMessage {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | Array<Record<string, unknown>>;
    reasoning_content?: string;
    tool_calls?: Array<{
        id: string;
        type: 'function';
        function: {
            name: string;
            arguments: string;
        };
    }>;
    tool_call_id?: string;
}
/** One automatically routed request body. */
export interface ClinePassWireBody {
    model: string;
    messages: ClinePassWireMessage[];
    stream: true;
    stream_options: {
        include_usage: true;
    };
    tools?: Array<{
        type: 'function';
        function: {
            name: string;
            description: string;
            parameters: Record<string, unknown>;
        };
    }>;
    temperature?: number;
    max_tokens?: number;
    /** The newer spelling of the output budget, for the models that reject `max_tokens`. */
    max_completion_tokens?: number;
    stop?: readonly string[];
    reasoning_effort?: string;
    /** Explicit thinking switch: the OpenAI-compatible spelling for a disabled reasoning level. */
    thinking?: {
        type: 'disabled';
    };
}
/**
 * Whether one model id names an OpenAI reasoning-era family that refuses the
 * legacy output-budget field.
 *
 * Transcribed from the official Cline baseline (cline/cline@ca7402c,
 * `sdk/packages/llms/src/providers/model-facts.ts`): the o-series (o1/o3/o4,
 * including -mini, -pro and dated variants) and gpt-5 and every later
 * single-digit family. Those models reject `max_tokens` and require
 * `max_completion_tokens`; every other id keeps the field it always sent.
 *
 * The boundaries are non-alphanumeric on BOTH sides, so `gpt-4o`, `gpt-35-turbo`,
 * `yolo1` and `chatgpt-5` never match, while `openai/o3-mini`, `azure-o1` and
 * `gpt-5.2` do. The version digit stays single on purpose: two digits would
 * match Azure's `gpt-35-turbo`.
 */
export declare function wantsCompletionTokens(modelId: string): boolean;
/**
 * Convert the harness conversation to wire messages.
 *
 * Tool results become standalone `role: 'tool'` messages. A user message
 * carrying an image switches to the OpenAI content-part array; a text-only one
 * keeps the plain-string form. An image nested in a tool result has no OpenAI
 * `tool` wire spelling, so it rides a following user message instead — the same
 * shape the shipped adapters use. Deferring that message until the next non-tool
 * message keeps a parallel group's answers contiguous.
 *
 * `developer` becomes `system`: the newer OpenAI spelling is not accepted by
 * every OpenAI-compatible gateway, while `system` is.
 */
export declare function serializeMessages(messages: readonly Message[], images: ResolvedRequestImages): ClinePassWireMessage[];
/**
 * Build the wire request for one harness call, before pinning.
 * @param options - the harness request (model, system, history, tools, sampling).
 * @param connection - resolved connection facts (default output budget).
 * @param images - attachmentId → prepared request version.
 */
export declare function buildClinePassBody(options: GenerateOptions, connection: {
    maxTokens: number;
}, images: ResolvedRequestImages): ClinePassWireBody;
/** Map an OpenAI `finish_reason` to the harness finish reason. */
export declare function mapFinishReason(reason: string): StreamChunk & {
    type: 'finish';
};
/**
 * Map OpenAI usage fields to disjoint harness counts.
 *
 * `prompt_tokens` includes cache hits per the OpenAI convention, and the harness
 * counts are disjoint, so cached tokens are subtracted out of `inputTokens`.
 */
export declare function mapUsage(usage: Record<string, unknown> | null | undefined): TokenUsage;
/**
 * Read one delta's reasoning text, tolerating both wire spellings.
 *
 * Prefers the string field, and falls back to joining the `reasoning_details`
 * parts, which is where a gateway that omits the flat field puts the same text.
 */
export declare function reasoningOf(delta: Record<string, unknown>): string | undefined;
/** Map a gateway error payload to a stable harness code. */
export declare function streamErrorCode(message: string, status?: number): string;
/**
 * Parse an SSE body into decoded JSON frames.
 * @param body - a web ReadableStream of UTF-8 bytes.
 * @returns every `data:` payload up to `[DONE]`.
 */
export declare function parseServerSentEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown | '[DONE]'>;
/**
 * Translate decoded SSE payloads into harness stream chunks.
 *
 * Deltas stream through as they arrive; block ends, usage and the finish reason
 * are all deferred to the `[DONE]` sentinel, so no chunk ever follows `finish`.
 * A completion with no content at all becomes an `EMPTY_RESPONSE` error finish
 * rather than a silent empty message.
 *
 * A missing `[DONE]` is not a failure by itself. Once a valid `finish_reason`
 * has been seen the response IS complete, and it closes exactly as a `[DONE]`
 * one does — block ends, usage and finish all preserved. A body that carried
 * content but never named a finish reason is a truncation, and still fails with
 * `STREAM_CLOSED`.
 */
export declare function translate(payloads: AsyncIterable<unknown | '[DONE]'>): AsyncGenerator<StreamChunk>;
//# sourceMappingURL=mapper.d.ts.map