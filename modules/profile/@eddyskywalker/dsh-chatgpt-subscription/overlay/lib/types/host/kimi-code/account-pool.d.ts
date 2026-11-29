import { AccountPoolCore, type AccountPoolRefreshOptions, type AccountSelectionHint, type PoolAccountShape, type PoolData } from '../common/account-pool.ts';
import type { CredentialStore } from '../token-store.ts';
import { FileCredentialStore, type KimiCodeCredentials } from './token-store.ts';
import type { PoolAccountQuotaDto } from '../../shared/account-pool-contracts.ts';
import type { KimiCodeAccount, KimiCodeAccountQuota, KimiCodeAccountSummaryDto, KimiCodeRegion } from '../../shared/kimi-code-contracts.ts';
/** One pooled Kimi Code account: the token pair plus the facts the card renders. */
export interface KimiCodePoolAccount extends PoolAccountShape<KimiCodeCredentials> {
    email?: string;
    nickname?: string;
    userId?: string;
    planName?: string;
    region?: KimiCodeRegion;
}
/** Encrypted pool file this line owns; the pre-pool credential file stays the mirror. */
export declare function kimiCodePoolPath(): string;
/**
 * Whether an alias is still the placeholder a sign-in mints, rather than a name
 * somebody recognises.
 *
 * Exported because the routes decide whether one more profile read is worth it:
 * a row still titled `账号 N` is exactly the row whose name nobody has learned.
 */
export declare function isPlaceholderAlias(alias: string): boolean;
/** Validate and normalize one whole pool document. */
export declare function parseKimiCodePoolData(value: unknown): PoolData<KimiCodePoolAccount>;
export interface KimiCodeAccountPoolOptions {
    /** Pre-pool credential file the pool mirrors its primary account into. */
    store?: FileCredentialStore;
    /** Test seam; production builds the platform backend from the pool path. */
    backend?: CredentialStore<PoolData<KimiCodePoolAccount>>;
    /** Accounts this pool accepts; defaults to the core's limit. */
    maxAccounts?: number;
}
/**
 * One account's own newest quota snapshot, in the shape the account card draws.
 *
 * The snapshot comes from 'client.ts''s per-account cache keyed by the pool
 * account id, and this is where this line's own numbers are translated into the
 * shared shape. Every judgement below trades a possibly-nice-looking bar for an
 * honest one:
 *
 * - a window whose consumed share nobody measured is DROPPED (`quotaWindow`
 *   returns null), because "0% used" and "not stated" are different claims. This
 *   parser only mints a window once it has a ratio, so a window that states none
 *   never reaches here at all — the drop is the second line of defence;
 * - `resetsAt` is already Unix MILLISECONDS on this line, so it is passed
 *   through and normalized rather than multiplied;
 * - the read time is the snapshot's own `fetchedAt`, which this line always
 *   sets. A snapshot with no read time is not a snapshot, and `poolQuota`
 *   reports that as undefined.
 *
 * A null snapshot means "this account was never read", which the card renders as
 * exactly that instead of drawing a zero.
 */
export declare function kimiCodePoolQuota(snapshot: KimiCodeAccountQuota | null): PoolAccountQuotaDto | undefined;
/**
 * Kimi Code's account pool.
 *
 * The credential is an OAuth pair whose refresh token rotates, so the pool owns
 * both the refresh and the write-back: two accounts must never be refreshed
 * through the same single-credential file.
 */
export declare class KimiCodeAccountPool extends AccountPoolCore<KimiCodeCredentials, KimiCodePoolAccount, KimiCodeAccountSummaryDto> {
    private readonly store;
    constructor(options?: KimiCodeAccountPoolOptions);
    /**
     * Pick the account for the next request.
     *
     * The returned credential carries its own region, OAuth host and base URL, so
     * the caller must use those rather than the process-wide defaults.
     *
     * @param selection - this request's own preference, used by the cache-affinity
     *   routing to put an account whose prefix cache is still warm first. Absent
     *   means the rotation strategy decides alone.
     */
    getEffectiveCredential(excludeIds?: ReadonlySet<string>, fetchFn?: typeof fetch, options?: AccountPoolRefreshOptions, selection?: AccountSelectionHint): Promise<{
        account: KimiCodePoolAccount;
        credentials: KimiCodeCredentials;
    }>;
    /**
     * Every pooled account's id with the region that decides its prefix group.
     *
     * The cache-affinity routing needs exactly two facts per account — which one
     * it is, and which regional service answers it, because each region keeps its
     * own prefix cache — and nothing else. Deliberately a narrow projection over
     * the pool document rather than a credential read: tokens never leave the
     * pool, and nothing here can be mistaken for a credential accessor.
     */
    accountScopes(): Promise<Array<{
        id: string;
        region: KimiCodeRegion | null;
    }>>;
    /** The pre-pool credential file this pool mirrors its primary account into. */
    mirrorStore(): FileCredentialStore;
    /**
     * Remember who the service says one pooled account is.
     *
     * Sign-in can only name an account through its token, which carries an id and
     * — for an account with a mailbox — an address. That is why a phone-signed-in
     * row is titled `账号 N` and never changes on its own: the nickname lives on
     * `/me`, which only the quota read asks, and nothing used to carry the answer
     * back to the row. Every reading now calls this with what the profile said, so
     * the card can name its own account without a re-sign-in.
     *
     * Only the placeholder yields: a name someone chose stays, because silently
     * renaming a row a user named is worse than leaving a default in place. The
     * learned facts also go into the mirrored credential, so a later re-sign-in
     * (which mints the alias from the credential) keeps the name, and so do the
     * single-account fallbacks that read that copy.
     */
    learnAccount(accountId: string, account: KimiCodeAccount): Promise<void>;
}
//# sourceMappingURL=account-pool.d.ts.map