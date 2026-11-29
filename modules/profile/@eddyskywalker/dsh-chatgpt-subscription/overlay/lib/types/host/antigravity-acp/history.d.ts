/**
 * Projection of this harness's conversation onto ACP prompt content, plus the
 * fingerprint that decides whether an existing ACP session may be reused.
 *
 * ACP has no message list: a session is created once, prompted, and then keeps
 * its own transcript. DSH, on the other hand, re-sends the whole assembled
 * history on every model call - including the calls that only exist because a
 * tool just ran. Both facts have to be reconciled, and this module is the seam:
 *
 * - **A new ACP session** is fed the entire DSH history as one prompt, because
 *   that history is the only transcript the model may rely on.
 * - **An existing ACP session** is fed only the messages DSH added since the
 *   last prompt, because the agent already has the rest.
 * - A mismatch (compaction, an edited turn, a rewritten prefix) means the ACP
 *   transcript can no longer be trusted as a prefix of DSH's: the session is
 *   abandoned and replayed in full, behind a history boundary marker. A different
 *   model is not a mismatch - it is a config option of the same conversation.
 *
 * The fingerprint is an HMAC-style digest rather than a stored transcript: it
 * costs one hash per message and never keeps a second copy of user content.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/history
 */
import type { GenerateOptions, Message } from '../common/llm-compat.ts';
import type { ResolvedRequestImages } from '../common/request-images.ts';
/** One ACP prompt content block. */
export type AcpPromptBlock = {
    type: 'text';
    text: string;
} | {
    type: 'image';
    mimeType: string;
    data: string;
};
/** ACP's own image ceiling per content block. */
export declare const ACP_MAX_INLINE_IMAGE_BYTES: number;
/**
 * The sentence every replayed transcript ends with.
 *
 * ACP has no notion of "this is the current task". A session created now and fed
 * a hundred messages is one long prompt, and a transcript that reads like a stack
 * of outstanding requests is exactly how a long session ends up redoing its first
 * request: the user writes "go with A" and the agent, reading a wall of earlier
 * instructions, starts over on the first one. The anchor marks where the history
 * ends and which line the turn is about.
 *
 * It is appended to a *replay* only. A fresh session's first prompt already ends
 * with the request it is answering, and a boundary sentence there would be noise
 * on every cold start.
 */
export declare const REPLAY_ANCHOR_INSTRUCTION: string;
/**
 * Heading of the oldest request copy in a replay, placed right after the
 * instructions so the task is readable before any history is.
 */
export declare const ACTIVE_REQUEST_HEADING = "[active request for this turn]";
/** Heading of the newest request copy - the one this turn answers. */
export declare const CURRENT_REQUEST_HEADING = "[current human request]";
/** Heading of the bounded plain-text archive a compacted replay carries. */
export declare const REPLAY_ARCHIVE_HEADING = "[archived conversation - context only]";
/**
 * Size above which a replay stops being a verbatim transcript.
 *
 * A long DSH session re-sends its whole history on every model call, and that
 * history carries each turn's tool traffic. Replaying it into a fresh session
 * produced multi-hundred-kilobyte prompts in which the actual request was a few
 * dozen characters at the end of a wall of already-finished work: the agent read
 * the wall and continued the old task. Above this budget the older turns are
 * archived as plain text instead.
 */
export declare const REPLAY_COMPACT_TRIGGER_CHARS = 200000;
/** Characters of older conversation a compacted replay keeps. */
export declare const REPLAY_ARCHIVE_CHARS = 60000;
/** Per-message ceiling inside that archive. */
export declare const REPLAY_MESSAGE_CHARS = 12000;
/** Ceiling for one copy of the request the replay answers. */
export declare const REPLAY_REQUEST_CHARS = 30000;
/** Content handed to `session/prompt` for one generation. */
export interface AcpPrompt {
    blocks: AcpPromptBlock[];
    /** Number of DSH messages this prompt covers, counted from the start of the history. */
    coveredMessages: number;
    /** Digest over the covered messages, used to recognise a matching prefix later. */
    fingerprint: string;
}
/**
 * Build the prompt for one generation.
 *
 * @param options - Normalized request options.
 * @param images - Images resolved for this request, keyed by attachment id.
 * @param fromMessage - Index of the first DSH message this prompt must carry; 0 replays everything.
 * @returns The blocks to send, plus what they cover.
 */
export declare function buildPrompt(options: GenerateOptions, images: ResolvedRequestImages, fromMessage: number): AcpPrompt;
/**
 * Digest over a message range.
 *
 * Only the parts the model can see take part: role, block type and payload. Ids
 * and sources are deliberately excluded, because DSH re-stamps them between
 * generations and a fingerprint that changed on every turn would force a cold
 * replay every time.
 *
 * @param messages - Normalized history.
 * @param from - First index covered.
 * @param to - One past the last index covered.
 * @returns Hex digest.
 */
export declare function fingerprintMessages(messages: readonly Message[], from: number, to: number): string;
/**
 * Digest over the tool catalogue an ACP session's bridge exposes.
 *
 * The catalogue is fixed when the session is created: the agent listed it once,
 * and the bridge answers `listChanged: false`, so a session resumed after the
 * harness's tool set changed would keep offering the old schemas to the agent. The
 * digest is therefore part of "may this session be reused", and a changed
 * catalogue forces a fresh session.
 *
 * @param tools - The tool schemas of one request.
 * @returns Hex digest; one catalogue always produces one value.
 */
export declare function fingerprintTools(tools: GenerateOptions['tools']): string;
/**
 * Whether `messages` still begins with everything a live ACP session has seen.
 *
 * @param messages - The history about to be sent.
 * @param covered - How many messages the session was last told about.
 * @param fingerprint - Digest that covered range produced at the time.
 * @returns whether the prefix is unchanged and at least one new message follows.
 */
export declare function canContinue(messages: readonly Message[], covered: number, fingerprint: string): boolean;
//# sourceMappingURL=history.d.ts.map