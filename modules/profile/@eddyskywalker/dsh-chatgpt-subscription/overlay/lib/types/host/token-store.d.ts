import type { CredentialStorageDto } from '../shared/contracts.ts';
/**
 * The adoption markers, as they hang off a credential this package stores.
 *
 * FLATTENED onto the credential rather than nested under it, for the same reason
 * the Claude line flattens its own: the pool's hooks (needsRefresh, refresh,
 * authRejectedReason) receive the CREDENTIAL and never the account record, so the
 * marker has to be reachable from there, and every other field a pooled row reads
 * already sits at the top level.
 *
 * A borrowed snapshot is never refreshed (the refresh token belongs to the client
 * that wrote the file, and two programs spending it invalidate each other), so the
 * marker is the whole difference between a row this plugin may rotate and a row
 * that is a snapshot until it expires. It is written on EVERY account the pool
 * creates, including the explicit false case, because the core merges a
 * re-authorization as { ...existing, ...created } and an omitted key would leave a
 * stored 'adopted: true' behind.
 */
export interface AdoptedCredentialMarkers {
    /** Literal true on a credential copied out of another application's sign-in. */
    adopted?: true;
    /** Which local sign-in it was taken from, e.g. 'codex'. */
    source?: string;
    /** The exact file it was read from, so a card can name it. */
    sourcePath?: string;
}
export interface StoredOAuthCredentials extends AdoptedCredentialMarkers {
    accessToken: string;
    refreshToken: string;
    idToken?: string;
    expiresAt: number;
    accountId?: string;
    /**
     * Stable id of the human who signed in, as `codex-identity.ts` read it out of
     * the tokens at sign-in.
     *
     * Persisted rather than re-derived on every read, so a rotation that hands back
     * an opaque access token cannot make one account look like two: the field
     * survives the rotation the same way `accountId` and `email` do.
     */
    userId?: string;
    email?: string;
    planType?: string;
}
export interface CredentialStore<T> {
    load(): Promise<T | null>;
    save(value: T): Promise<void>;
    clear(): Promise<void>;
}
/**
 * A stored document that cannot be read back as one.
 *
 * Distinct from a store that did not answer, on purpose. A corrupt document is
 * something the NEXT WRITE repairs; an unreadable store is not, and recovering
 * from it as if the pool were empty is how a transient keyring failure erases
 * every account: the read comes back empty, the caller mutates the empty pool and
 * saves it. Stores throw this class for their own "payload is invalid" case and
 * leave availability failures as plain errors, which is the only distinction the
 * pool core needs (see `AccountPoolCore.loadPoolData`).
 */
export declare class CorruptStoredDocumentError extends Error {
    constructor(message: string, options?: ErrorOptions);
}
/** Whether a store failure means "this document does not parse", not "the store is unreachable". */
export declare function isCorruptStoredDocument(error: unknown): error is CorruptStoredDocumentError;
export interface TokenStore extends CredentialStore<StoredOAuthCredentials> {
    readonly storage: Omit<CredentialStorageDto, 'available'>;
}
/** Test seam and non-persistent development store. Never used by apply(). */
export declare class MemoryTokenStore implements TokenStore {
    readonly storage: {
        readonly kind: "memory";
        readonly encrypted: false;
    };
    private value;
    load(): Promise<StoredOAuthCredentials | null>;
    save(value: StoredOAuthCredentials): Promise<void>;
    clear(): Promise<void>;
}
export declare function parseStoredCredentials(value: unknown): StoredOAuthCredentials;
//# sourceMappingURL=token-store.d.ts.map