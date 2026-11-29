/**
 * One guided retry after a Kimi tool-argument stream enters a runaway shape.
 *
 * The failed attempt is already settled before `agent/request-error` runs. The
 * recovery notice is appended AFTER it, so the next same-step deriveMessages()
 * sees the instruction without changing the system prompt or tool declarations.
 * `agent.steer()` is deliberately not used: it targets a later step boundary.
 */
export interface RecoveryContext {
    on?(event: string, listener: (...args: never[]) => unknown): (() => void) | undefined;
}
/** The model-facing recovery instruction; raw tool arguments never enter it. */
export declare function createKimiToolArgumentRecoveryMessage(code: string): unknown;
/** Install the one-per-step request recovery hook. */
export declare function installKimiToolArgumentRecovery(ctx: RecoveryContext): () => void;
//# sourceMappingURL=tool-argument-recovery.d.ts.map