/**
 * Route an automatic compaction summary to a model other than the one that
 * built the conversation.
 *
 * A host computes the summary on the conversation's own model unless its
 * compaction config names another route. That config is preset-owned, so this
 * plugin cannot offer it as a setting; it re-routes the call one layer down,
 * at the `llm/stream` waterfall, where a compaction request is identifiable by
 * its `purpose` and every preset passes through.
 *
 * Three rules shape the listener:
 *
 * - **Refuse before sending what cannot work.** A video block has no wire
 *   fallback on a target that does not take video, so the request would fail
 *   after paying for it. The payload is inspected first and the conversation
 *   model keeps the call instead.
 * - **Buffer, then fall back.** A host turns an adapter throw into a terminal
 *   `finish` chunk instead of an exception, and a half-written summary is
 *   worthless, so the alternate attempt is collected first. Only a complete one
 *   is released downstream; anything else falls back to the conversation model
 *   and is recorded, because a fallback the operator cannot see is a cost they
 *   did not agree to.
 * - **Do not impose an output cap.** The host asks for 65 536 tokens of summary
 *   by default; the official client sends no cap at all and lets the route
 *   decide, so the cap is dropped for the re-routed call.
 *
 * The setting itself is now scoped to one line. It is presented on the Kimi Code
 * tab, so only a session whose own provider is `scopeProvider` (kimi-code) is
 * ever re-routed: every other line's compaction passes through untouched, no
 * matter what target is configured. The candidate directory still spans every
 * line, because a kimi-code summary may legitimately be written elsewhere.
 *
 * @module dsh-chatgpt-subscription/compaction-route
 */
import { type CompactionPayloadNeeds, type CompactionRouteTarget, type CompactionSkipReason } from '../../shared/compaction-route.ts';
/** The subset of `llm/stream` options this router reads or replaces. */
export interface CompactionStreamOptions {
    readonly provider?: string | undefined;
    readonly model?: string | undefined;
    /** `compaction` on an auxiliary summary call; absent on a conversation turn. */
    readonly purpose?: string | undefined;
    /** Output cap the host attaches; dropped on a re-routed call. */
    readonly maxTokens?: number | undefined;
    readonly messages?: readonly CompactionMessage[] | undefined;
    readonly tools?: readonly unknown[] | undefined;
    readonly sessionId?: string | undefined;
    readonly signal?: AbortSignal | undefined;
}
/** One request message, narrowed to the content blocks the router inspects. */
export interface CompactionMessage {
    readonly content?: readonly CompactionBlock[] | undefined;
}
/** One content block; only its type is read. */
export interface CompactionBlock {
    readonly type?: string | undefined;
}
/** A chunk as it crosses the stream boundary; only the finish reason is read. */
export interface CompactionChunk {
    readonly type: string;
    readonly reason?: {
        readonly kind?: string | undefined;
    } | undefined;
}
/** The `llm/stream` waterfall listener this router registers. */
export type CompactionStreamListener = (options: CompactionStreamOptions, next: () => AsyncIterable<CompactionChunk>) => AsyncIterable<CompactionChunk>;
/** One entry of the provider model directory, as the decision needs it. */
export interface CompactionModelInfo {
    readonly provider: string;
    readonly id: string;
    readonly inputModalities?: readonly string[] | undefined;
}
/** What the last compaction attempt did, for the settings surface. */
export type CompactionRouteOutcome = {
    readonly kind: 'routed';
    readonly provider: string;
    readonly model: string;
    readonly at: number;
    /** The payload carried images the target cannot take inline. */
    readonly imagesProjected: boolean;
} | {
    readonly kind: 'fell-back';
    readonly provider: string;
    readonly model: string;
    readonly at: number;
    readonly reason: string;
} | {
    readonly kind: 'skipped';
    readonly at: number;
    readonly reason: CompactionSkipReason;
};
/** Services the router needs, injected so the decision is testable without a host. */
export interface CompactionRouteDeps {
    /** Issue one request through the LLM service, re-entering the waterfall. */
    readonly stream: (options: CompactionStreamOptions) => AsyncIterable<CompactionChunk>;
    /**
     * The only provider whose sessions may be re-routed.
     *
     * A session on any other provider is released untouched, whatever
     * `readTarget` reports: this setting is offered on one line's settings page,
     * so it must not spend another line's quota or change another line's output.
     */
    readonly scopeProvider: string;
    /** The live target; read per request so a settings change applies at once. */
    readonly readTarget: () => CompactionRouteTarget | null;
    /** Provider directory lookup; absent leaves every target admissible. */
    readonly listModels?: ((provider: string) => Promise<readonly CompactionModelInfo[]>) | undefined;
}
/** The context surface this router needs, declared structurally per harness generation. */
export interface CompactionRouteContext {
    on?(event: 'llm/stream', listener: CompactionStreamListener, options?: {
        readonly global?: boolean;
    }): unknown;
    logger?: {
        warn(message: string): void;
    } | undefined;
}
/** Live handle: the last outcome for a settings card, plus teardown. */
export interface CompactionRouteHandle {
    status(): CompactionRouteOutcome | null;
    dispose(): void;
}
/**
 * Install the `llm/stream` listener.
 *
 * Returns `undefined` when the host exposes no event bus, so a caller can skip
 * installation instead of failing the plugin's load.
 *
 * @param ctx - structural context: the event bus and a logger.
 * @param deps - the LLM stream, the scoped provider, the live target, and the
 *   optional directory.
 * @returns the live handle, or `undefined` on a host without an event bus.
 */
export declare function installCompactionRoute(ctx: CompactionRouteContext, deps: CompactionRouteDeps): CompactionRouteHandle | undefined;
/**
 * Read what the payload actually carries.
 * @param options - the compaction request.
 * @returns whether it carries an image or a video block.
 */
export declare function payloadNeeds(options: CompactionStreamOptions): CompactionPayloadNeeds;
/**
 * Build the request for the chosen target: the same conversation, no output cap.
 * @param options - the original compaction request.
 * @param target - the route to send it to.
 * @returns a detached request object.
 */
export declare function withoutOutputCap(options: CompactionStreamOptions, target: CompactionRouteTarget): CompactionStreamOptions;
//# sourceMappingURL=index.d.ts.map