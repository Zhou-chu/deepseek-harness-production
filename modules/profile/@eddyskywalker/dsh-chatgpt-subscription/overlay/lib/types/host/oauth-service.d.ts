import type { DeviceLoginStartDto, LoginEventDto, LoginStartDto, OAuthStatusDto, PublicErrorDto } from '../shared/contracts.ts';
import type { CodexAccountPool } from './codex-account-pool.ts';
import type { StoredOAuthCredentials, TokenStore } from './token-store.ts';
type FetchLike = typeof fetch;
type LoginListener = (event: LoginEventDto) => void;
export declare class OAuthServiceError extends Error {
    readonly code: PublicErrorDto['code'];
    /** Token-endpoint status when the failure came from a response. */
    readonly status?: number | undefined;
    constructor(code: PublicErrorDto['code'], message: string, 
    /** Token-endpoint status when the failure came from a response. */
    status?: number | undefined);
}
/**
 * How the credential will be used, which decides who may serve it.
 *
 * `'request'` (default) is a metered model request: rotation, cooldowns and the
 * pool's cached-quota verdict all apply.
 *
 * `'tool'` is a ChatGPT call that is *not* metered against the Codex
 * rate-limit window — web search, web fetch, image generation. It reads the
 * account already serving the conversation and ignores cooldowns, because a
 * spent Codex window must not take those tools offline; they keep working with
 * the very same access token.
 */
export type CredentialPurpose = 'request' | 'tool';
export interface CredentialAccess {
    /** Defaults to `'request'`. */
    purpose?: CredentialPurpose;
}
export interface OAuthServiceOptions {
    fetchFn?: FetchLike;
    now?: () => number;
    random?: (size: number) => Buffer;
    logger?: Pick<Console, 'info' | 'warn'>;
    /** Test seam; production always uses the five-minute compatibility default. */
    loginTimeoutMs?: number;
    /**
     * Account pool this service drives.
     *
     * With a pool the service signs accounts in and refreshes them per account
     * while the pool decides which one serves a request; without one it keeps
     * serving the single stored credential exactly as before.
     */
    pool?: CodexAccountPool;
}
export declare class OAuthService {
    private readonly store;
    private readonly fetchFn;
    private readonly now;
    private readonly random;
    private readonly logger;
    private readonly loginTimeoutMs;
    private readonly loginEvents;
    private readonly listeners;
    private activeLogin;
    /**
     * True between taking the login slot and having something to put in
     * {@link activeLogin}.
     *
     * Both starts have work to do before the login exists (a storage read, the
     * device grant), and that work is awaited. A check made before the first
     * `await` and an assignment made after it do not exclude each other: two
     * overlapping calls both pass the check, the second overwrites the first, and
     * the first flow's `AbortController` becomes unreachable — Cancel stops the
     * wrong flow and the abandoned one keeps polling until its grant expires.
     */
    private startPending;
    private refreshPromise;
    private lastLoginError;
    private disposed;
    private readonly pool;
    /**
     * Bumped whenever this process writes credentials.
     *
     * Combined with the pool's own revision by {@link currentIdentityRevision} so
     * a caller can tell whether the account behind the credentials may have moved
     * without paying for a credential read to find out.
     */
    private credentialRevision;
    private readonly refreshInFlight;
    constructor(store: TokenStore, options?: OAuthServiceOptions);
    status(): Promise<OAuthStatusDto>;
    /**
     * The pool slice of the status DTO.
     *
     * A pool that cannot be read is reported as empty rather than failing the
     * whole status call: the card must still render the connection section.
     */
    private readPoolStatus;
    /**
     * Take the one login slot, or say that it is taken.
     *
     * Called synchronously, before the first `await` of the start it belongs to:
     * nothing can suspend between the check and the flag, so two overlapping
     * starts cannot both get through. The caller's `finally` releases the flag once
     * the login itself is in {@link activeLogin} (or the start has failed).
     */
    private beginStart;
    startLogin(): Promise<LoginStartDto>;
    /** The body of {@link startLogin}, with the slot already taken. */
    private startBrowserLogin;
    cancelLogin(loginId: string): void;
    /**
     * Start a device-code sign-in, the path a headless host can finish.
     *
     * Answers as soon as the grant exists, with the code the user has to type and
     * the page to type it on; the wait for confirmation runs in the background and
     * reports through the same event stream the browser flow uses, so the card
     * needs no second mechanism and cancellation is the same call.
     */
    startDeviceLogin(): Promise<DeviceLoginStartDto>;
    /** The body of {@link startDeviceLogin}, with the slot already taken. */
    private startDeviceLoginInner;
    subscribe(loginId: string, listener: LoginListener): (() => void) | null;
    refresh(): Promise<OAuthStatusDto>;
    /**
     * Sign out.
     *
     * @param accountId - pooled account to remove; omit to remove the account
     *   that would serve the next request (the pool promotes another one), which
     *   is what a single "sign out" button means to a pool user.
     */
    logout(accountId?: string): Promise<void>;
    /**
     * A cheap, in-memory verdict on whether the serving account may have changed.
     *
     * Reading a credential is expensive — on Windows it is a DPAPI unprotect
     * through a spawned `powershell.exe` (~200 ms) — so a per-account cache must
     * not have to read one just to learn that it is still the same account.
     * Comparing this value against a previously observed one costs nothing, and
     * any path that can move which account serves a request bumps it: a pool
     * write (sign-in, delete, pin, rotation) or a credential write in this
     * process (sign-in, logout, token refresh).
     *
     * It is deliberately conservative: a spurious change costs one credential
     * read, while a missed change would report one account's data under another
     * account's name.
     */
    currentIdentityRevision(): number;
    /**
     * The credential to use next.
     *
     * @param forceRefresh - refresh even a token that is not close to expiry,
     *   which is how a 401 discovered mid-request recovers.
     * @param access - who is asking. A `'tool'` caller (web search, fetch, image
     *   generation) bypasses the pool's rotation state: an account cooling down
     *   after a Codex 429 still holds a working token for those endpoints, and
     *   refusing it there turned "your Codex window is spent" into a bogus
     *   "credentials are required" on every web search.
     */
    credentials(forceRefresh?: boolean, access?: CredentialAccess): Promise<StoredOAuthCredentials>;
    /**
     * The credential to use next, together with the pool row that owns it.
     *
     * The settings card keys each account's quota snapshot by the row the reading
     * was made for, and the credential cannot do that job: a refresh rotates its
     * tokens, and an account may state no id of its own. Callers that care about
     * identity ask here; every other caller keeps using {@link credentials} and
     * sees no difference.
     *
     * @param forceRefresh - refresh even a token that is not close to expiry.
     * @param access - who is asking; see {@link credentials}.
     */
    credentialSelection(forceRefresh?: boolean, access?: CredentialAccess): Promise<{
        accountId?: string;
        credentials: StoredOAuthCredentials;
    }>;
    dispose(): void;
    private exchangeCode;
    /**
     * Write freshly redeemed credentials into the pool, unless the sign-in was
     * cancelled while the token answer was on its way.
     *
     * The abort check used to live only in the poll loop, *after* the exchange, so
     * a Cancel landing between the token `200` and the write left the host having
     * answered `{cancelled:true}` and published `cancelled` while the pool quietly
     * gained an account. The check belongs at the last moment before the write —
     * the narrower the window, the fewer writes it misses.
     */
    private persistCredentials;
    /**
     * Ask for a device code, and normalise what the grant says about itself.
     *
     * `interval` arrives as a *string* (`"5"`) on the live service and
     * `expires_at` as an ISO timestamp, so both are parsed rather than trusted to
     * be the type they should be. A grant that states neither still works: the
     * defaults are the values the service actually uses.
     */
    private requestDeviceGrant;
    /**
     * Wait for the user to confirm the code, then redeem the grant.
     *
     * Three rules, and each one is a way this loop goes wrong if it is dropped:
     * the wait between polls is the grant's own `interval` (clamped, see
     * {@link pollDelayMs}); no single wait runs past the deadline; and nothing is
     * accepted at or after the deadline, because a grant that expired upstream is
     * not a sign-in — redeeming it would surface the server's error as if the
     * user's code had failed.
     */
    private pollDeviceGrant;
    /**
     * One confirmation check.
     *
     * `403`/`404` (and any payload whose status says pending) mean "not yet" — the
     * user has not typed the code or has not confirmed it. Everything else is
     * terminal and carries the status with any error code the service named, so
     * the card can say what happened instead of polling until the deadline.
     */
    private pollDeviceToken;
    private refreshCredentials;
    /**
     * Refresh one account's tokens on behalf of the pool.
     *
     * Deliberately different from the single-credential path: a rejected refresh
     * token must NOT wipe the whole credential store (other pooled accounts are
     * unaffected), and the write-back belongs to the pool, which owns the account
     * record. Concurrent calls for one identity share a single redemption, since
     * the refresh token rotates.
     */
    refreshAccount(credentials: StoredOAuthCredentials, fetchFn?: FetchLike): Promise<StoredOAuthCredentials>;
    private performRefresh;
    private loadAuthenticated;
    private statusFromCredentials;
    /**
     * The `login` slice of the status, shared by both branches above.
     *
     * A device flow also carries its code: the card is the only place the user can
     * read it, and a settings page opened a second time (or reloaded) would
     * otherwise show "waiting" with nothing to type anywhere on it.
     */
    private loginStatus;
    private completeLogin;
    private failLogin;
    private cancelActive;
    private publish;
    private assertAvailable;
}
export declare function buildAuthorizationUrl(verifier: string, state: string): string;
export declare function publicError(error: unknown, fallback?: PublicErrorDto['code']): PublicErrorDto;
export {};
//# sourceMappingURL=oauth-service.d.ts.map