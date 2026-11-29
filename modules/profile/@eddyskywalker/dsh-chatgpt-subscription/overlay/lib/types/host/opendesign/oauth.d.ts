import type { OpenDesignOAuthCredentials } from './token-store.ts';
/** An auth failure with the HTTP facts a caller can judge. */
export declare class OpenDesignOAuthError extends Error {
    readonly status?: number;
    readonly code?: string;
    constructor(message: string, options?: {
        status?: number;
        code?: string;
        cause?: unknown;
    });
}
/** One device authorization, as the create call returns it. */
export interface OpenDesignDeviceAuthorization {
    deviceId: string;
    userCode: string;
    activationUrl: string;
    deviceSecret: string;
    expiresAt: number;
    pollIntervalSeconds: number;
}
/** Step 1: create one device authorization. */
export declare function startOpenDesignDeviceAuth(fetchFn: typeof fetch, { apiBase, host, signal, timeoutMs, }: {
    apiBase?: string;
    host: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignDeviceAuthorization>;
/** One poll verdict: still waiting, or the issued credential pair. */
export type OpenDesignDevicePoll = {
    pending: true;
} | {
    pending: false;
    credentials: OpenDesignOAuthCredentials;
};
/**
 * Step 3: one poll of the device grant.
 *
 * Completion is read from the payload's SHAPE: `runtimeKey`/`controlKey`
 * present means approved, whatever `status` says; a non-pending status with no
 * keys is a refusal (denied or expired), reported with the service's own words.
 */
export declare function pollOpenDesignDevice(fetchFn: typeof fetch, authorization: Pick<OpenDesignDeviceAuthorization, 'deviceId' | 'deviceSecret'>, { apiBase, signal, timeoutMs, }?: {
    apiBase?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}): Promise<OpenDesignDevicePoll>;
/** One login flow, as the settings card renders it. */
export type OpenDesignLoginStatus = 'idle' | 'pending' | 'complete' | 'failed' | 'cancelled';
export interface OpenDesignLoginFlow {
    id: string;
    status: OpenDesignLoginStatus;
    userCode: string;
    verificationUri: string;
    expiresAt: number;
    intervalSeconds: number;
    error: string;
    accountAlias: string;
}
export interface OpenDesignLoginOptions {
    fetchFn: typeof fetch;
    /** AMR control-plane base; a test seam and a deployment override. */
    apiBase?: string;
    /** This machine's name, recorded on the authorization the console lists. */
    host(): string;
    /** Persist a newly signed-in account; throws make the flow fail. */
    onLogin(credentials: OpenDesignOAuthCredentials): Promise<void>;
    logger?: {
        warn(message: string, ...args: unknown[]): void;
    };
}
/**
 * One device-authorization sign-in at a time.
 *
 * Polling is driven by the card (`GET /login/status`): each request makes at
 * most one AMR call, and only after the advertised interval has elapsed. A host
 * restart therefore loses the pending flow rather than keeping a poll loop
 * alive with no reader — the same contract the sibling lines use.
 */
export declare class OpenDesignLoginManager {
    private readonly options;
    private flow;
    private sequence;
    constructor(options: OpenDesignLoginOptions);
    /** Start a new flow, cancelling any previous one. */
    begin({ signal }?: {
        signal?: AbortSignal;
    }): Promise<OpenDesignLoginFlow>;
    /** The latest flow, or null when this process never started one. */
    current(): OpenDesignLoginFlow | null;
    /**
     * Advance one flow and return its state.
     *
     * A flow the caller does not name is not advanced: two cards (or a stale one)
     * cannot spend each other's polls.
     */
    status(id: string, { signal, timeoutMs }?: {
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<OpenDesignLoginFlow>;
    /** Abandon one flow; a late browser confirmation is then ignored. */
    cancel(id: string): boolean;
    /** Mark every flow cancelled for teardown. */
    dispose(): void;
}
//# sourceMappingURL=oauth.d.ts.map