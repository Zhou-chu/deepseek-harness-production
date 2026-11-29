/**
 * Sign-in for the Antigravity (ACP) line.
 *
 * This line owns no credentials. The official `agy` process signs itself in,
 * stores its own token in its own store, and refreshes it on its own schedule;
 * what this module can do is *start* that sign-in and *ask* whether it worked.
 *
 * Two consequences follow, and they are the whole design:
 *
 * - **The browser is opened exactly once.** ACP authenticate opens it for
 *   protocol-driven methods; only a server that exclusively offers terminal
 *   login falls back to agy acp --login. Nothing here calls openBrowser.
 * - **"Signed in" is a probe, not a flag.** There is no local state to read: the
 *   only truthful answer comes from asking the agent to create a session, which
 *   is what {@link probeAuth} does. A failed probe is reported as "not signed in",
 *   never as a stale cached "yes".
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/login
 */
import { AcpClient } from './acp-client.ts';
import type { AcpLaunch } from './adapter.ts';
import type { AntigravityAcpAuthDto } from '../../shared/antigravity-acp-contracts.ts';
/** How long the login launcher may run before it is considered detached. */
export declare const LOGIN_LAUNCH_BUDGET_MS = 10000;
/**
 * How long a launcher is watched for a start-up failure before it is left alone.
 *
 * A successful sign-in keeps the process alive until the browser callback lands,
 * so this may not wait for the exit: it only has to catch the failures that
 * happen before the CLI ever gets going - an executable that cannot be spawned,
 * or a command line the CLI rejects.
 */
export declare const LOGIN_FAILURE_WINDOW_MS = 1000;
/** Budget for one auth probe. */
export declare const AUTH_PROBE_BUDGET_MS = 30000;
/** What starting a sign-in produced. */
export interface LoginStartResult {
    /** True when a sign-in process was started. */
    started: boolean;
    /** Why it could not start, when it could not. */
    error?: string;
}
/**
 * Start the official sign-in.
 *
 * Protocol-driven methods run through ACP authenticate. A server that only
 * offers terminal-login keeps the detached agy acp --login fallback. Both paths
 * return after the start-up window instead of waiting for the browser callback,
 * and both surface an early process or protocol failure instead of claiming
 * that sign-in started.
 *
 * @param launch - The resolved executable.
 * @returns whether a process was started, and why it was not.
 */
export declare function startLogin(launch: AcpLaunch): Promise<LoginStartResult>;
/**
 * Ask the agent whether it currently holds usable credentials.
 *
 * A session is created and immediately abandoned: that is the smallest request
 * that exercises the whole credential path (the server needs the account to build
 * a session, including its model list and tier).
 *
 * @param client - A freshly spawned client.
 * @param signal - Cancellation.
 * @returns The auth state and, when signed in, the tier the server reported.
 */
export declare function probeAuth(client: AcpClient, signal?: AbortSignal): Promise<AntigravityAcpAuthDto>;
//# sourceMappingURL=login.d.ts.map