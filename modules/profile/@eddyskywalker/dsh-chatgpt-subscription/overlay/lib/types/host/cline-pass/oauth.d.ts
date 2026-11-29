/**
 * Cline account sign-in: WorkOS device authorization followed by Cline's token
 * registration, plus the refresh chain.
 *
 * The official clients implement exactly this sequence (Cline repo
 * `sdk/packages/core/src/auth/cline.ts` + `auth/provider-auth-registry.ts`):
 *
 * 1. `POST https://api.workos.com/user_management/authorize/device` with the
 *    public client id → `device_code`, `user_code`, `verification_uri_complete`;
 * 2. the user confirms the code in a browser;
 * 3. `POST https://api.workos.com/user_management/authenticate` polls the device
 *    grant → WorkOS `access_token` / `refresh_token`;
 * 4. `POST {cline}/api/v1/auth/register` exchanges those for Cline's own session
 *    (access, rotating refresh, expiry, user info);
 * 5. later, `POST {cline}/api/v1/auth/refresh` renews it.
 *
 * The chat bearer is `workos:<access>` — the prefix is part of the token the
 * official clients send, not a display detail. See `formatClineApiKey` in the
 * same repo.
 *
 * The constants below are transcribed from
 * `sdk/packages/shared/src/runtime/cline-environment.ts` (production entry).
 *
 * @module dsh-chatgpt-subscription/cline-pass-oauth
 */
import { type ClinePassOAuthCredentials } from './token-store.ts';
export declare const CLINE_WORKOS_CLIENT_ID = "client_01K3A541FN8TA3EPPHTD2325AR";
export declare const CLINE_WORKOS_API_BASE = "https://api.workos.com";
export declare const CLINE_WORKOS_DEVICE_PATH = "/user_management/authorize/device";
export declare const CLINE_WORKOS_AUTHENTICATE_PATH = "/user_management/authenticate";
/** One WorkOS device authorization, as the card renders it. */
export interface ClinePassDeviceAuthorization {
    deviceCode: string;
    userCode: string;
    verificationUri: string;
    verificationUriComplete?: string;
    expiresInSeconds: number;
    pollIntervalSeconds: number;
}
/** A token/refresh failure with the HTTP facts a caller can judge. */
export declare class ClinePassOAuthError extends Error {
    readonly status?: number;
    readonly code?: string;
    constructor(message: string, options?: {
        status?: number;
        code?: string;
        cause?: unknown;
    });
}
/** Whether a refresh failure means the session is gone and a sign-in is needed. */
export declare function isClinePassInvalidGrant(error: unknown): boolean;
/** The auth root for one chat base URL. */
export declare function clineAuthBaseURL(chatBaseURL: string): string;
/** One auth sub-path under the chat base. */
export declare function clineAuthURL(chatBaseURL: string, path: string): string;
/** Step 1: ask WorkOS for a device code. */
export declare function startClinePassDeviceAuth(fetchFn: typeof fetch, { signal, timeoutMs }?: {
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<ClinePassDeviceAuthorization>;
/** Step 4: exchange WorkOS tokens for a Cline session. */
export declare function registerClinePassTokens(fetchFn: typeof fetch, { baseURL, accessToken, refreshToken, signal, timeoutMs, base, }: {
    baseURL: string;
    accessToken: string;
    refreshToken: string;
    signal?: AbortSignal;
    timeoutMs?: number;
    base?: Partial<ClinePassOAuthCredentials>;
}): Promise<ClinePassOAuthCredentials>;
/** Renew one Cline session. The refresh token rotates, so persist the result. */
export declare function refreshClinePassCredentials(fetchFn: typeof fetch, credentials: ClinePassOAuthCredentials, { baseURL, signal, timeoutMs, }: {
    baseURL: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<ClinePassOAuthCredentials>;
/** Whether one session should be refreshed before its next use. */
export declare function clinePassNeedsRefresh(credentials: ClinePassOAuthCredentials, now: number): boolean;
/** One login flow, as the settings card renders it. */
export type ClinePassLoginStatus = 'idle' | 'pending' | 'complete' | 'failed' | 'cancelled';
export interface ClinePassLoginFlow {
    id: string;
    status: ClinePassLoginStatus;
    userCode: string;
    verificationUri: string;
    expiresAt: number;
    intervalSeconds: number;
    error: string;
    accountAlias: string;
}
export interface ClinePassLoginOptions {
    fetchFn: typeof fetch;
    /** The line's current chat base URL. */
    baseURL(): string;
    /** Persist a newly signed-in account; throws make the flow fail. */
    onLogin(credentials: ClinePassOAuthCredentials): Promise<void>;
    logger?: {
        warn(message: string, ...args: unknown[]): void;
    };
}
/**
 * One device-code sign-in at a time.
 *
 * Polling is driven by the card (`GET /login/status`): each request makes at
 * most one WorkOS call, and only after the advertised interval has elapsed. A
 * host restart therefore loses the pending flow rather than keeping a poll loop
 * alive with no reader — the same contract the Step Code line uses.
 */
export declare class ClinePassLoginManager {
    private readonly options;
    private flow;
    private sequence;
    constructor(options: ClinePassLoginOptions);
    /** Start a new flow, cancelling any previous one. */
    begin({ signal }?: {
        signal?: AbortSignal;
    }): Promise<ClinePassLoginFlow>;
    /** The latest flow, or null when this process never started one. */
    current(): ClinePassLoginFlow | null;
    /**
     * Advance one flow and return its state.
     *
     * A flow the caller does not name is not advanced: two cards (or a stale one)
     * cannot spend each other's polls.
     */
    status(id: string, { signal, timeoutMs }?: {
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<ClinePassLoginFlow>;
    /** Abandon one flow; a late browser confirmation is then ignored. */
    cancel(id: string): boolean;
    /** Mark every flow cancelled for teardown. */
    dispose(): void;
}
//# sourceMappingURL=oauth.d.ts.map