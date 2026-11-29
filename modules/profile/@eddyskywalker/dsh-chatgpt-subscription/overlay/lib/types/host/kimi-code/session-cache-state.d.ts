/**
 * Durable per-session cache state for the Kimi route.
 *
 * Kimi's prefix cache lives on the service, but everything a status card needs
 * to describe it - when this conversation last ran, how large its prompt is, and
 * why the last request's prefix broke - used to live in process memory only. A
 * restart therefore erased the one fact the expiry hint depends on, exactly when
 * the user resumes a task and pays for the whole prompt again: the card showed
 * an empty state instead of "this conversation sat idle past the cache lifetime".
 *
 * This module keeps that state on disk, in the same storages directory the
 * preferences store uses, so the hint and the attribution survive a restart.
 * It is a diagnostic: nothing here changes a request.
 * @module dsh-chatgpt-subscription/kimi-code-session-cache-state
 */
import { CommonSessionCacheStateStore } from '../common/session-cache-state.ts';
import type { KimiCodeRequestDiagnostic } from '../../shared/kimi-code-contracts.ts';
/**
 * Conversations kept in the document.
 *
 * The hint only ever describes a conversation that ran recently, so an install
 * that opens hundreds of sessions does not need all of them on disk. Old entries
 * are dropped by {@link SessionCacheStateStore.write} in updatedAt order, which
 * is the same order the "most recent conversation" fallback reads.
 */
export declare const MAX_SESSION_RECORDS = 64;
/** Bounded request evidence retained per conversation. */
export declare const MAX_REQUEST_DIAGNOSTICS = 20;
/** One conversation's cache state, as it survives the process. */
export interface KimiCodeSessionCacheRecord {
    /** When this conversation last sent a request, epoch ms. */
    lastActiveAt: number;
    /**
     * Prompt tokens of the most recent request (cache read + fresh input + cache write).
     *
     * The LAST request, not the rolling total: the expiry hint is about how much
     * the next turn will have to reprocess, and summing every turn of a long
     * conversation would overstate that by an order of magnitude.
     */
    totalTokens: number;
    /** Rolling totals for the card, mirroring the mapper's per-session stats. */
    requests: number;
    cachedTokens: number;
    freshTokens: number;
    outputTokens: number;
    cacheWriteTokens: number;
    cacheWrite5mTokens: number;
    cacheWrite1hTokens: number;
    /**
     * Whether the service ever stated a cache-write count for this conversation.
     *
     * Durable for the same reason the totals are: after a restart the card still
     * has to tell "the service reported zero writes" from "the service never said
     * anything", and this record is then the only evidence either way. Absent in
     * records written before the field existed, which reads as silence — the
     * conservative side, and the one that cannot invent a number.
     */
    cacheWriteReported?: boolean;
    /** Cause attributed to the most recent request's prefix break, when there was one. */
    lastDrift?: string;
    /**
     * Prompt tokens of this conversation's FIRST request that came from cache.
     *
     * The only measurement of cross-session inheritance: a brand-new conversation
     * can read a prefix another conversation wrote minutes earlier, because the
     * service matches the cache by content rather than by conversation. Written
     * once, when the first request closes, and never rewritten — later turns pile
     * up their own reads and would drown the one number that answers "did this
     * conversation start warm".
     */
    firstRequestCachedTokens?: number;
    /** Total prompt tokens that first request carried (cache read + fresh input + cache write). */
    firstRequestPromptTokens?: number;
    /** Cache-read tokens from the most recent request, when this build recorded them. */
    lastRequestCachedTokens?: number;
    /** Newly processed input tokens from the most recent request. */
    lastRequestFreshTokens?: number;
    /** Prompt size of the request before the most recent one; the continuation baseline. */
    previousRequestPromptTokens?: number;
    /** Pool account that served the most recent successful usage-bearing request. */
    lastAccountId?: string;
    /** When that successful account observation was recorded, epoch ms. */
    lastAccountAt?: number;
    /** Most recent requests, oldest first, capped at MAX_REQUEST_DIAGNOSTICS. */
    recentRequests?: KimiCodeRequestDiagnostic[];
    /**
     * Consecutive warmup-qualified hits recorded for this session, when non-zero.
     *
     * Optional and only persisted on secondary/explicit state updates so the
     * initial turn record shape stays byte-identical when no warmup streak exists.
     */
    warmupConsecutiveHits?: number;
    /**
     * Identities of the images this session has already given back to the image
     * budget.
     *
     * Durable because the budget is STICKY: a picture that was omitted stays
     * omitted for the rest of the conversation, and a restart that forgot that
     * would send the picture again and rebuild the cached prefix on the very
     * next turn.
     */
    budgetDropped?: string[];
    /** Base64 image bytes the most recent request carried. */
    lastRequestImageBytes?: number;
    /** Image occurrences the most recent request replaced with a placeholder. */
    lastDroppedImages?: number;
    /** When any field above last changed, epoch ms. Used for pruning and ordering. */
    updatedAt: number;
}
/** Where the document lives; beside the other plugin-owned JSON. */
export declare function sessionCacheStatePath(): string;
/**
 * Per-session cache state held in one JSON document.
 *
 * Reads are synchronous because every caller is answering a status request or
 * closing a turn, both of which are allowed to block on a file this size. Writes
 * are debounced: a turn reports once, and several turns in flight must not
 * rewrite the document several times.
 */
export declare class SessionCacheStateStore extends CommonSessionCacheStateStore<KimiCodeSessionCacheRecord> {
    constructor(filePath?: string, maxEntries?: number);
    /** Append bounded request evidence, including a first request that failed before usage. */
    noteRequest(sessionId: string, request: KimiCodeRequestDiagnostic): void;
    /** Update the warmup streak without creating a record for an unknown session. */
    noteWarmupStreak(sessionId: string, consecutiveHits: number): void;
}
/** What the running process knows about one conversation, before any disk read. */
export interface SessionCacheViewInput {
    /** Last activity the process remembers, if the conversation ran in it. */
    memoryLastActiveAt?: number;
    /** Prompt tokens the process has seen for this conversation; 0 when none. */
    memoryTotalTokens: number;
}
/**
 * Combine process memory with the durable record into the hint's two inputs.
 *
 * The process supplies the idle baseline whenever it has served the conversation,
 * because only it knows about the turn that just ended. The prompt size comes
 * from the file when it has one: the record is rewritten at every turn close, so
 * it holds the LAST request's size, while the process only offers a sum across
 * every turn of the conversation - which can overstate the next turn's cost by
 * an order of magnitude. With no conversation named the file is the only source,
 * because a process aggregate spans several conversations and would make "this
 * conversation's prompt" a number no single conversation has.
 * @param sessionId - Conversation being described; omit for "the most recent".
 * @param memory - What this process knows about it.
 * @param durable - What the last run on this machine left behind.
 * @returns the idle baseline and prompt size the expiry rule needs.
 */
export declare function resolveSessionCacheView(sessionId: string | undefined, memory: SessionCacheViewInput, durable: KimiCodeSessionCacheRecord | undefined): {
    lastActiveAt?: number;
    totalTokens: number;
};
/** The process-wide store the adapter writes and the routes read. */
export declare const sessionCacheState: SessionCacheStateStore;
//# sourceMappingURL=session-cache-state.d.ts.map