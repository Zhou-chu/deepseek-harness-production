/**
 * Generation history for the MiniMax Code video tools.
 *
 * The two video tools (`minimax_generate_video` / `minimax_understand_video`) are
 * called by the MODEL, so before this store existed the only trace of a clip was
 * the file on disk: a user who closed the session could not tell which clips they
 * had already spent quota on. This store is that ledger, and it is deliberately
 * narrow.
 *
 * WHAT IS STORED, AND WHAT IS NOT. One row per finished generation: when, which
 * model, which ratio and duration, the WORKSPACE-RELATIVE path, the byte count and
 * the upstream task id. `videoPath` is workspace-relative because the workspace
 * moves with the user (a repo can be cloned anywhere) and an absolute path would
 * go stale the moment it did; the byte count is what lets the card render a row
 * before the (potentially hundreds of MB) file is read. THE VIDEO ITSELF IS NEVER
 * STORED HERE - not the bytes, not a copy, not a thumbnail. A history file that
 * carried media would double every generation on disk, and this store's whole job
 * is to point at the file the media store already wrote.
 *
 * WHY IT IS ENCRYPTED. It holds no token and nothing secret, and the sibling
 * lines' rule is that a store under `$DSH_HOME` which is easy to protect is
 * protected: the same platform credential backend the siblings use (Windows
 * CurrentUser DPAPI, macOS Keychain, Linux Secret Service) reads and writes it, so
 * the format on disk is that backend's own envelope rather than plain JSON. A
 * plaintext fallback is kept for a platform with no backend at all, because a
 * history a user cannot read on an unusual host is worse than a history that is
 * merely not encrypted - and the file carries no credential either way.
 *
 * Path: `$DSH_HOME/storages/minimax-code-video-history.json` (Windows appends
 * `.dpapi`, exactly like every sibling credential file), matching the path the
 * sibling stores in this line already use (`minimax-code-files.json`,
 * `minimax-code-models.json`).
 *
 * @module dsh-chatgpt-subscription/minimax-code/video-history
 */
import type { CredentialStore } from '../token-store.ts';
/** How many rows the ledger keeps. Older rows fall off the tail. */
export declare const MAX_VIDEO_HISTORY_ENTRIES = 100;
/**
 * One finished generation.
 *
 * Every field except `durationSeconds` is always present: a row without them could
 * not be rendered as a row at all, so a document missing one is treated as
 * corrupt and dropped rather than repaired with a guess.
 */
export interface MinimaxVideoHistoryEntry {
    /** Unix milliseconds the clip finished writing. */
    readonly createdAtMs: number;
    /** Model id the submit named, exactly as it was sent. */
    readonly model: string;
    /** Effective ratio, or absent when the linkage sent no ratio field. */
    readonly ratio?: string;
    /** Duration the service reported for the settled task, in seconds. */
    readonly durationSeconds?: number;
    /** Workspace-relative, POSIX-separated path of the written file. */
    readonly videoPath: string;
    /** Exact byte length of that file. */
    readonly bytes: number;
    /** Upstream task id, for diagnosis and follow-up. */
    readonly taskId: string;
}
/** The stored document. The version marker is what lets a later build migrate. */
export interface MinimaxVideoHistoryDocument {
    readonly version: 1;
    readonly entries: readonly MinimaxVideoHistoryEntry[];
}
/** What one generation records. The timestamp is added by the store. */
export interface MinimaxVideoHistoryRecord {
    readonly model: string;
    readonly ratio?: string;
    readonly durationSeconds?: number;
    readonly videoPath: string;
    readonly bytes: number;
    readonly taskId: string;
}
/** Path of the history file. Mirrors {@link fileHistoryPath} in the sibling stores. */
export declare function videoHistoryPath(): string;
/**
 * Validate and normalize one stored row.
 *
 * A row that cannot be rendered is DROPPED rather than repaired: the history is a
 * convenience, and inventing a byte count or a path would put a row in front of
 * the user that describes nothing. Nothing here throws - the whole document goes
 * through this per row, and one corrupt row must not hide the ninety-nine good
 * ones beside it.
 *
 * @param value - one parsed row.
 * @returns the normalized entry, or undefined to drop it.
 */
export declare function parseHistoryEntry(value: unknown): MinimaxVideoHistoryEntry | undefined;
/**
 * Normalize a whole parsed document.
 *
 * A document this build cannot recognise yields an EMPTY history rather than an
 * error: the file is read on every settings-card view and after every generation,
 * and a hand-edited or forward-versioned file must degrade to "no history yet"
 * instead of making the card unusable.
 *
 * @param value - parsed JSON, or anything else.
 * @returns the normalized document.
 */
export declare function parseHistoryDocument(value: unknown): MinimaxVideoHistoryDocument;
/**
 * Prepend one record and trim the tail.
 *
 * Newest first, so the card renders the most recent clip without sorting, and a
 * duplicate task id REPLACES its earlier row: a generation retried after a
 * timeout settles on the same upstream task, and two rows for one clip would
 * count one generation twice.
 *
 * @param document - the current document.
 * @param record - the generation to add.
 * @param now - timestamp to stamp it with.
 * @returns the next document.
 */
export declare function appendHistoryEntry(document: MinimaxVideoHistoryDocument, record: MinimaxVideoHistoryRecord, now: number): MinimaxVideoHistoryDocument;
/**
 * The generation ledger for this machine.
 *
 * Reads and writes are serialized per file so two generations settling at once
 * cannot each read the same document and have the second silently discard the
 * first. The queue is process-wide and keyed by resolved path, exactly like the
 * credential store's.
 */
export declare class MinimaxVideoHistoryStore {
    private readonly filePath;
    private readonly backend;
    private readonly queue;
    /**
     * @param filePath - override for tests; defaults to {@link videoHistoryPath}.
     * @param backend - override for tests; defaults to the platform backend.
     */
    constructor(filePath?: string, backend?: CredentialStore<MinimaxVideoHistoryDocument> | undefined);
    /** Where this store writes. Reported by the card so the path is never a mystery. */
    path(): string;
    /** Whether the stored document is encrypted at rest by a platform backend. */
    encryptedAtRest(): boolean;
    /**
     * Read the ledger.
     *
     * Never throws: a missing, unreadable or corrupt file yields an empty history, so
     * one bad write cannot make the video tools or the settings card fail.
     *
     * @returns the stored document.
     */
    read(): Promise<MinimaxVideoHistoryDocument>;
    /**
     * The rows the card renders, newest first.
     *
     * @returns the entries alone, which is what the route answers with.
     */
    list(): Promise<readonly MinimaxVideoHistoryEntry[]>;
    /**
     * Record one finished generation.
     *
     * Read-modify-write under the per-file queue. A failure to record is REPORTED to
     * the caller but is never allowed to fail a generation that already succeeded:
     * the video is on disk and paid for either way.
     *
     * @param record - the generation to add.
     * @param now - timestamp override for tests.
     * @returns the document as written.
     */
    record(record: MinimaxVideoHistoryRecord, now?: number): Promise<MinimaxVideoHistoryDocument>;
    /** Write the whole document through the platform backend or the plaintext file. */
    private write;
    /**
     * Run one operation after everything already queued for this file.
     *
     * @param operation - the read-modify-write.
     * @returns its result.
     */
    private serialize;
}
/**
 * A store that keeps the ledger in memory and writes nothing.
 *
 * Two callers use it. A test that exercises a generation end to end does not want
 * either side effect of the real store: on Windows every uncached read spawns a
 * `powershell.exe` DPAPI helper, and either way the row lands in the developer's
 * personal `$DSH_HOME`. And a host with no platform backend and an unwritable home
 * still gets a readable history for the length of the process.
 */
export declare class InMemoryVideoHistoryStore {
    private document;
    /** @returns the in-memory file label, so the card can say where it is (nowhere). */
    path(): string;
    /** @returns false: nothing on disk to encrypt. */
    encryptedAtRest(): boolean;
    /** @returns the stored document. */
    read(): Promise<MinimaxVideoHistoryDocument>;
    /** @returns the entries alone, newest first. */
    list(): Promise<readonly MinimaxVideoHistoryEntry[]>;
    /**
     * Append one row in memory.
     *
     * @param record - the generation.
     * @param now - timestamp to stamp it with.
     * @returns the document as stored.
     */
    record(record: MinimaxVideoHistoryRecord, now?: number): Promise<MinimaxVideoHistoryDocument>;
}
/** What the routes need from a store; both implementations satisfy it. */
export type MinimaxVideoHistoryPort = Pick<MinimaxVideoHistoryStore | InMemoryVideoHistoryStore, 'path' | 'encryptedAtRest' | 'read' | 'list' | 'record'>;
/**
 * The process-wide history store.
 *
 * A test run gets the in-memory store unless something installed one explicitly.
 * That default is deliberate rather than convenient: the video tool's own test
 * suite drives real generations through this hook, and on Windows each row would
 * otherwise spawn a DPAPI helper and append to the developer's real ledger. A
 * suite that WANTS the file behaviour installs a store through
 * {@link setMinimaxVideoHistoryStore} and gets exactly that.
 *
 * @returns the process-wide store.
 */
export declare function minimaxVideoHistory(): MinimaxVideoHistoryPort;
/**
 * Test seam: replace or drop the process-wide store.
 *
 * @param store - the store to install, or undefined to rebuild on next use.
 */
export declare function setMinimaxVideoHistoryStore(store: MinimaxVideoHistoryPort | undefined): void;
/**
 * Record one finished generation, never throwing.
 *
 * Called from the video tool right after the clip is on disk. A recording failure
 * must not turn a SUCCESSFUL generation into an error the user sees: the clip
 * exists and the quota is spent either way, so the failure is logged and dropped.
 *
 * @param record - the generation.
 * @param logger - the host logger, when the caller has one.
 * @returns whether the row was written.
 */
export declare function recordMinimaxVideoGeneration(record: MinimaxVideoHistoryRecord): Promise<boolean>;
/** @returns the last recording failure, or undefined when the last write succeeded. */
export declare function lastMinimaxVideoHistoryFailure(): string | undefined;
/** Test seam: forget the last recording failure. */
export declare function resetMinimaxVideoHistoryFailure(): void;
//# sourceMappingURL=video-history.d.ts.map