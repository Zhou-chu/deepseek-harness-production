/**
 * OpenDesign wire mapping: the harness conversation in, an OpenAI-compatible
 * `chat/completions` body out; decoded SSE frames in, harness stream chunks out.
 *
 * The request order rules matter more than they look: an assistant message
 * carrying `tool_calls` must be followed immediately by one `tool` message per
 * call id, or a validating gateway rejects the whole request with "insufficient
 * tool messages following tool_calls message". Everything that would otherwise
 * land inside that run is held back until the group closes.
 *
 * @module dsh-chatgpt-subscription/opendesign-mapper
 */
import { type StreamChunk, type TokenUsage } from '@deepseek-ai/dsh-llm';
import { type GenerateOptions, type Message } from '../common/llm-compat.ts';
import { type ResolvedRequestImages } from '../common/request-images.ts';
/** The sentence a no-content finish carries, shared with the sibling lines. */
export declare const NO_ANSWER_PHRASE = "ended the turn without an answer or a tool call";
/** One OpenAI wire message. */
export interface OpenDesignWireMessage {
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
/** One request body, as sent to the gateway. */
export interface OpenDesignWireBody {
    model: string;
    messages: OpenDesignWireMessage[];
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
    /**
     * DeepSeek's own spelling for "do not think". Sent INSTEAD of
     * `reasoning_effort`, never beside it.
     */
    thinking?: {
        type: 'disabled';
    };
}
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
 * every OpenAI-compatible gateway, while `system` is. A tool addition or
 * removal carried by such a message is replayed as its own system sentence —
 * the `in-history` shape this route declares — and ordinary text is kept
 * beside it. A message that contributes neither is dropped rather than sent as
 * an empty system turn.
 *
 * A user message that carries no text and no image contributes nothing to a
 * chat request, so it is dropped too; a pure tool-result message never took that
 * path, because its answers travel as `tool` messages.
 */
export declare function serializeMessages(messages: readonly Message[], images: ResolvedRequestImages): OpenDesignWireMessage[];
/**
 * Whether one model id is a DeepSeek model.
 *
 * The vendor prefix is stripped before the compare, so the bare wire id this
 * line ships (`deepseek-v4.1-flash`) and a vendor-qualified spelling
 * (`deepseek/deepseek-v4-pro`, as a sibling registry writes it) both match,
 * while an id that merely mentions the word — a gateway alias such as
 * `my-deepseek-proxy` — does not. Only DeepSeek's own chat endpoint documents
 * the `thinking` field, which is why the translation below is scoped to it
 * rather than applied to every model that offers a `none` level.
 */
export declare function isDeepSeekModel(model: string): boolean;
/**
 * Whether one model id names a family that refuses the legacy output-budget
 * field.
 *
 * Transcribed from the official OpenDesign baseline (nexu-io/open-design,
 * `apps/daemon/src/integrations/openai-chat-token-params.ts`): only the newer
 * chat-completions families reject `max_tokens`. The generic OpenAI-compatible
 * path stays on the legacy field by default, so the id is matched at its START
 * — `gpt-5`, `gpt-5.6-luna` and `o3-mini` take `max_completion_tokens`, while
 * `gpt-6-luna`, `openai/gpt-5` and `o2` keep `max_tokens`.
 */
export declare function usesMaxCompletionTokens(model: string): boolean;
/**
 * Whether one gateway refusal is the official "use max_completion_tokens"
 * wording.
 *
 * Transcribed from the official OpenDesign baseline: the refusal names the
 * field it rejects AND the field it wants. That wording is the only one a
 * request may be replayed for — any other 400 is the caller's mistake.
 */
export declare function isUnsupportedMaxTokensError(detail: string): boolean;
/**
 * The same request with its output budget moved to the newer field.
 *
 * This is the ONE downgrade a request may make: the gateway refused the
 * legacy field by name, so the budget travels in the field it asked for
 * instead. A body that never carried the legacy field is returned unchanged.
 */
export declare function withCompletionTokens(body: OpenDesignWireBody): OpenDesignWireBody;
/**
 * Build the wire request for one harness call.
 * @param options - the harness request (model, system, history, tools, sampling).
 * @param connection - resolved connection facts (default output budget).
 * @param images - attachmentId → prepared request version.
 */
export declare function buildOpenDesignBody(options: GenerateOptions, connection: {
    maxTokens: number;
}, images: ResolvedRequestImages): OpenDesignWireBody;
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
/** The gateway's error string, whichever envelope it arrived in. */
export declare function errorText(error: unknown): string;
/** Whether the payload is a bare error object rather than a completion chunk. */
export declare function isErrorPayload(payload: unknown): payload is {
    error: unknown;
};
/** Whether one refusal is the plan withholding a MODEL rather than a bad key. */
export declare function isModelEntitlementDenial(message: string, status?: number): boolean;
/**
 * Whether one refusal is about the credential at all.
 *
 * A 401 is unambiguous: the gateway did not accept the key. A 403 is not. The
 * gateway also uses it for "this plan does not include this model", and that is
 * exactly how OpenDesign answers an entitlement denial, so the status alone
 * cannot decide. Every 403 used to read as a rejected key, which stood healthy
 * accounts down over a refusal that only ever concerned one model; the payload
 * now has to name the credential. `command-code` reached the same verdict for
 * the same reason (see `isCommandCodeModelAccessDenied`).
 */
export declare function isAuthenticationError(message: string, status?: number): boolean;
/**
 * Map a gateway error payload to a stable harness code.
 *
 * OpenDesign meters in dollar-denominated credits, so the exhausted state reads
 * as an insufficient-balance/credits refusal, not a window name: 402, or the
 * gateway's own wording about credits/balance running out, is QUOTA. Anything
 * merely mentioning a plan or a limit is NOT — a temporary billing-lookup
 * failure must not stand an account down.
 */
export declare function streamErrorCode(message: string, status?: number): string;
/**
 * Parse an SSE body into decoded JSON frames.
 *
 * The parser's contract is the sibling line's and stays unsoftened: a body that
 * ends without `[DONE]` is reported by THROWING `STREAM_CLOSED` after its last
 * frame. An SSE parser cannot tell a gateway that closes politely after the
 * terminal frame from a truncated response, because it never interprets
 * `finish_reason` — so it must not decide that question for its callers either.
 * That verdict belongs to {@link translate}, which has the frames, and absorbs
 * this one code from its input.
 * @param body - a web ReadableStream of UTF-8 bytes.
 * @returns every `data:` payload up to `[DONE]`, then throws `STREAM_CLOSED`.
 */
export declare function parseServerSentEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown | '[DONE]'>;
/**
 * Translate decoded SSE payloads into harness stream chunks.
 *
 * Deltas stream through as they arrive; block ends, usage and the finish reason
 * are all deferred to the end of the answer, so no chunk ever follows `finish`.
 * A completion with no content at all becomes an `EMPTY_RESPONSE` error finish
 * rather than a silent empty message.
 *
 * The end of the answer is either the `[DONE]` sentinel or the end of the body
 * AFTER a terminal `finish_reason` arrived. Some gateways close the socket
 * instead of writing the sentinel, and failing such an answer threw away content
 * the caller had already received.
 *
 * The parser still raises `STREAM_CLOSED` for a body with no sentinel — that is
 * its contract and it is not widened here. The signal is absorbed where the
 * frames are available instead (see {@link tolerateMissingSentinel}), and only
 * then does the finish reason decide: a body that stated one closes like any
 * other, and a body that never stated one is truncation and still fails with
 * `STREAM_CLOSED`. No other input failure is absorbed.
 */
export declare function translate(payloads: AsyncIterable<unknown | '[DONE]'>): AsyncGenerator<StreamChunk>;
//# sourceMappingURL=mapper.d.ts.map