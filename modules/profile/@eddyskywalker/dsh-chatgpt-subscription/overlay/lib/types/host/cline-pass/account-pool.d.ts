import { AccountPoolCore, type PoolAccountShape, type PoolData } from '../common/account-pool.ts';
import type { CredentialStore } from '../token-store.ts';
import { FileCredentialStore, type ClinePassCredentials } from './token-store.ts';
import type { AccountPoolStatusDto, AccountRotationStrategy } from '../../shared/account-pool-contracts.ts';
import type { ClinePassAccountSummaryDto } from '../../shared/cline-pass-contracts.ts';
/** One pooled Cline Pass key: the bearer key plus the display facts the card renders. */
export interface ClinePassPoolAccount extends PoolAccountShape<ClinePassCredentials> {
    /** Model id this account last served, for the card's detail line. */
    lastModelId?: string;
}
export type ClinePassPoolStatusDto = AccountPoolStatusDto;
/** Encrypted pool file this line owns. */
export declare function clinePassPoolPath(): string;
/** The credential name the standalone plugin reads when no key was pasted. */
export declare const CLINE_PASS_API_KEY_ENV = "CLINE_PASS_API_KEY";
/**
 * Stable identity of one key.
 *
 * Cline hands the user a bare key and nothing else — no account id, no email —
 * so the key's own digest is the only identity available. It is never written
 * anywhere: it exists to tell two pasted keys apart inside the pool document,
 * and it is not a credential and cannot be used as one.
 */
export declare function clinePassAccountKey(credentials: ClinePassCredentials): string;
/** Validate and normalize one whole pool document. */
export declare function parseClinePassPoolData(value: unknown): PoolData<ClinePassPoolAccount>;
export interface ClinePassAccountPoolOptions {
    /** Pre-pool credential file the pool mirrors its primary account into. */
    store?: FileCredentialStore;
    /** Test seam; production builds the platform backend from the pool path. */
    backend?: CredentialStore<PoolData<ClinePassPoolAccount>>;
    maxAccounts?: number;
    /** The line's current chat base URL, used when an account names none. */
    baseURL?: () => string;
}
/**
 * Cline Pass's account pool.
 *
 * Two credential kinds share one pool: an OAuth session (WorkOS device sign-in,
 * rotating refresh token, expiry) and a legacy static API key. The kernel's
 * refresh hooks are wired for the first and are no-ops for the second.
 */
export declare class ClinePassAccountPool extends AccountPoolCore<ClinePassCredentials, ClinePassPoolAccount, ClinePassAccountSummaryDto> {
    private readonly store;
    constructor(options?: ClinePassAccountPoolOptions);
    /**
     * Pick the key for the next request, skipping accounts already tried.
     *
     * The credential carries its own base-URL override, so the account and the key
     * are returned together.
     */
    getEffectiveCredential(excludeIds?: ReadonlySet<string>, fetchFn?: typeof fetch): Promise<{
        account: ClinePassPoolAccount;
        credentials: ClinePassCredentials;
    }>;
    /** The pre-pool credential file this pool mirrors its primary account into. */
    mirrorStore(): FileCredentialStore;
    /** The rotation strategy as the settings card renders it. */
    strategy(): Promise<AccountRotationStrategy>;
    /** Remember which model an account last served, best-effort. */
    recordModel(accountId: string, model: string): Promise<void>;
}
//# sourceMappingURL=account-pool.d.ts.map