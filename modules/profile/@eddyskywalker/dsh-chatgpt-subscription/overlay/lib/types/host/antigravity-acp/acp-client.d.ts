/**
 * Minimal ACP v1 client over stdio JSON-RPC.
 *
 * Why hand-written: the protocol surface this line needs is small and stable
 * (initialize / session\/* / a handful of notifications), and this repository's
 * rule is that a provider line adds no runtime dependency it cannot justify. The
 * official SDK would be a second protocol implementation inside a bundle that
 * already ships one transport per line; the frames below are transcribed from
 * the running server's own output, not from a specification draft.
 *
 * Two invariants shape this file:
 *
 * 1. **stdout carries protocol only.** Anything this process wants to say goes to
 *    stderr or nowhere. A stray `console.log` in a caller would corrupt the
 *    stream, so nothing here writes to stdout either.
 * 2. **A frame is a complete line.** NDJSON split across chunk boundaries is
 *    normal on a pipe; splitting on the newline is therefore not "good enough",
 *    it is the only correct rule, and a decoder must carry its remainder.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/acp-client
 */
/** One JSON-RPC request id. */
export type AcpRequestId = number;
/** One decoded protocol message. Unknown shapes stay opaque on purpose. */
export interface AcpMessage {
    jsonrpc?: string;
    id?: AcpRequestId | string;
    method?: string;
    params?: unknown;
    result?: unknown;
    error?: {
        code?: number;
        message?: string;
        data?: unknown;
    };
}
/** How the client reaches the agent process. */
export interface AcpSpawnOptions {
    /** Absolute path to the executable. */
    command: string;
    /** Arguments after the executable; `acp` is added by the caller. */
    args?: readonly string[];
    /** Working directory for the agent process. */
    cwd: string;
    /** Extra environment entries layered over a scrubbed copy of this process's environment. */
    env?: Readonly<Record<string, string>>;
    /** Parent for this process's private temporary directory; defaults to DSH's ACP cache. */
    tempRoot?: string;
    /** Grace after stdin EOF before the process is killed. */
    disposeEofGraceMs?: number;
    /** Grace between the kill signal and a forced termination. */
    disposeGraceMs?: number;
}
/** Handlers the session layers install on one connection. */
export interface AcpClientHandlers {
    /** A `session/update` notification, already unwrapped to its `update` payload. */
    onSessionUpdate?(sessionId: string, update: Record<string, unknown>): void;
    /** A `session/request_permission` request; return the chosen option id or undefined to cancel. */
    onPermissionRequest?(sessionId: string, params: Record<string, unknown>): Promise<string | undefined> | string | undefined;
    /** Called once when the child exits, with the reason it will be reported as. */
    onExit?(detail: AcpExitDetail): void;
    /** Called whenever bytes arrive, so a watchdog can tell a slow model from a dead pipe. */
    onActivity?(): void;
}
/** Why the agent process is gone. */
export interface AcpExitDetail {
    /** Exit code when the process exited normally. */
    code?: number | null;
    /** Signal when it was terminated. */
    signal?: string | null;
    /** A bounded, human-readable tail of stderr; never contains a protocol frame. */
    stderrTail?: string;
}
/** One ACP method failure, classified for the adapter's error mapping. */
export declare class AcpError extends Error {
    readonly code: number | undefined;
    constructor(message: string, code?: number);
}
/** PyInstaller onefile needs time to unpack and to remove its own `_MEI` directory after stdin EOF. */
export declare const ACP_DISPOSE_EOF_GRACE_MS = 60000;
/** A second, shorter bound applies only after the graceful EOF window has elapsed. */
export declare const ACP_DISPOSE_KILL_GRACE_MS = 10000;
/**
 * One live ACP connection.
 *
 * A connection is not reentrant: the adapter owns turn sequencing, and this class
 * only guarantees that a response settles its own request and that a notification
 * reaches its handler in arrival order.
 */
export declare class AcpClient {
    private readonly child;
    private readonly decoder;
    private readonly pending;
    private remainder;
    private nextId;
    private closed;
    private stderrTail;
    private handlers;
    private readonly disposeEofGraceMs;
    private readonly disposeGraceMs;
    private readonly temp;
    private exitDetail;
    constructor(options: AcpSpawnOptions, handlers?: AcpClientHandlers);
    /** Whether the underlying process is still running. */
    get alive(): boolean;
    /**
     * Replace the handlers for the next turn.
     *
     * A warm process outlives the turn that started it, and every turn owns its own
     * update queue and bridge. Re-binding is how a pooled connection is handed to
     * the next turn without leaking the previous turn's queue into it.
     *
     * @param handlers - the next turn's callbacks.
     */
    rebind(handlers: AcpClientHandlers): void;
    /** The exit facts, once the process is gone. */
    get exit(): AcpExitDetail | undefined;
    /**
     * Send one request and resolve with its `result`.
     *
     * @param method - ACP method name.
     * @param params - Method parameters.
     * @param signal - Caller cancellation; aborting rejects this request only.
     * @returns The `result` payload, opaque to this class.
     */
    request(method: string, params: unknown, signal?: AbortSignal): Promise<unknown>;
    /** Send one notification (no response expected). */
    notify(method: string, params: unknown): void;
    /**
     * Stop the process.
     *
     * Closing stdin first gives the agent its documented shutdown path; only a
     * process that does not exit inside the grace is signalled. Both graces are
     * bounded so a wedged child cannot hold a turn forever.
     */
    dispose(): Promise<void>;
    private write;
    private consume;
    private dispatch;
    private handleServerRequest;
    private failAll;
}
//# sourceMappingURL=acp-client.d.ts.map