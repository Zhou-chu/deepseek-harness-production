import type { RelayOneQuotaDto } from '../../shared/relayone-contracts.ts';
import { type RelayOneCredentialStore } from './token-store.ts';
export declare const RELAYONE_TOKEN_USAGE_URL: string;
export declare const RELAYONE_STATUS_URL: string;
export declare const RELAYONE_QUOTA_TTL_MS = 60000;
export declare function idleRelayOneQuota(): RelayOneQuotaDto;
export interface RelayOneQuotaOptions {
    fetchFn?: typeof fetch;
    ttlMs?: number;
    now?: () => number;
}
/** Credential-scoped New API token quota with a 60-second single-flight cache. */
export declare class RelayOneQuotaReader {
    private readonly store;
    private readonly fetchFn;
    private readonly ttlMs;
    private readonly now;
    private value;
    private scope;
    private refreshing;
    private epoch;
    constructor(store: RelayOneCredentialStore, options?: RelayOneQuotaOptions);
    snapshot(): RelayOneQuotaDto;
    reset(): void;
    startRefresh(force?: boolean): void;
    refresh(force?: boolean): Promise<void>;
}
//# sourceMappingURL=quota.d.ts.map