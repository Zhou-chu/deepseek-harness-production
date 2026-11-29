/**
 * A cached answer to "is the agent signed in?".
 *
 * The only truthful way to answer that question is to ask the agent - there is
 * no local state this plugin may read - and asking costs a whole process spawn
 * plus a session creation. The settings card polls, the hub overview polls, and
 * every one of those reads used to spawn its own process: three cards on one
 * screen meant three `agy` launches, and the slowest one decided when the page
 * rendered.
 *
 * So the answer is cached for a short window. The window is short because a user
 * who just signed in must not have to wait a minute to see it; it is non-zero
 * because a poll must not be a process launch. `login/start` and the explicit
 * refresh route invalidate it, which is exactly when the answer is known to have
 * changed.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/auth-cache
 */
import type { AntigravityAcpAuthDto } from '../../shared/antigravity-acp-contracts.ts';
/**
 * How long one probe answers for.
 *
 * Ten minutes, not one. A probe is a whole `agy` process plus a `session/new`
 * against Google, and the card, the hub overview and the composer badge each poll
 * this route - at a one-minute window that was a process launch per minute for a
 * question whose answer changes only when the user signs in or out. Those two
 * events are exactly what invalidates the cache (`login/start`, `login/status`,
 * the refresh click), so the window does not delay a real state change.
 */
export declare const AUTH_CACHE_TTL_MS: number;
/** The cache itself. */
export declare class AcpAuthCache {
    private readonly probe;
    private readonly now;
    private readonly ttlMs;
    private value;
    private fetchedAt;
    private inflight;
    /**
     * @param probe - Reads the real state; called at most once per window.
     * @param now - Clock seam.
     * @param ttlMs - How long one answer stays valid.
     */
    constructor(probe: () => Promise<AntigravityAcpAuthDto>, now?: () => number, ttlMs?: number);
    /** The cached answer, when one is still valid. */
    peek(): AntigravityAcpAuthDto | undefined;
    /**
     * Read the state, reusing a valid answer or one in-flight probe.
     *
     * @param options - `force` bypasses the window (after a sign-in, after a refresh click).
     * @returns The auth state; a failed probe answers "not signed in" rather than throwing.
     */
    read(options?: {
        force?: boolean;
    }): Promise<AntigravityAcpAuthDto>;
    /** Forget the answer, e.g. because a sign-in was just started. */
    invalidate(): void;
}
//# sourceMappingURL=auth-cache.d.ts.map