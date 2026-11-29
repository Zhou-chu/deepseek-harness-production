import { AccountPoolCore, type PoolAccountShape, type PoolData } from '../common/account-pool.ts';
import type { CredentialStore } from '../token-store.ts';
import { FileCredentialStore, type OpenDesignCredentials } from './token-store.ts';
import type { AccountPoolStatusDto, AccountRotationStrategy } from '../../shared/account-pool-contracts.ts';
import type { OpenDesignAccountSummaryDto } from '../../shared/opendesign-contracts.ts';
/** One pooled OpenDesign key: the bearer key plus the display facts the card renders. */
export interface OpenDesignPoolAccount extends PoolAccountShape<OpenDesignCredentials> {
    /** Model id this account last served, for the card's detail line. */
    lastModelId?: string;
}
export type OpenDesignPoolStatusDto = AccountPoolStatusDto;
/** Encrypted pool file this line owns. */
export declare function opendesignPoolPath(): string;
/** The credential name a deployment can export instead of pasting a key. */
export declare const OPENDESIGN_API_KEY_ENV = "OPENDESIGN_API_KEY";
/** Stable identity of one key; see token-store for why the digest is safe to hold. */
export declare function opendesignAccountKey(credentials: OpenDesignCredentials): string;
/** Validate and normalize one whole pool document. */
export declare function parseOpenDesignPoolData(value: unknown): PoolData<OpenDesignPoolAccount>;
export interface OpenDesignAccountPoolOptions {
    /** Pre-pool credential file the pool mirrors its primary account into. */
    store?: FileCredentialStore;
    /** Test seam; production builds the platform backend from the pool path. */
    backend?: CredentialStore<PoolData<OpenDesignPoolAccount>>;
    maxAccounts?: number;
}
/**
 * OpenDesign's account pool.
 *
 * One credential kind only: a static API key. None of the kernel's refresh
 * hooks apply, so they are simply not wired — a key has no expiry to refresh
 * against, and a rejected key is replaced, not refreshed.
 */
export declare class OpenDesignAccountPool extends AccountPoolCore<OpenDesignCredentials, OpenDesignPoolAccount, OpenDesignAccountSummaryDto> {
    private readonly store;
    constructor(options?: OpenDesignAccountPoolOptions);
    /**
     * Pick the key for the next request, skipping accounts already tried.
     *
     * The credential carries its own base-URL override, so the account and the key
     * are returned together.
     */
    getEffectiveCredential(excludeIds?: ReadonlySet<string>, fetchFn?: typeof fetch): Promise<{
        account: OpenDesignPoolAccount;
        credentials: OpenDesignCredentials;
    }>;
    /** The pre-pool credential file this pool mirrors its primary account into. */
    mirrorStore(): FileCredentialStore;
    /** The rotation strategy as the settings card renders it. */
    strategy(): Promise<AccountRotationStrategy>;
    /** Remember which model an account last served, best-effort. */
    recordModel(accountId: string, model: string): Promise<void>;
}
//# sourceMappingURL=account-pool.d.ts.map