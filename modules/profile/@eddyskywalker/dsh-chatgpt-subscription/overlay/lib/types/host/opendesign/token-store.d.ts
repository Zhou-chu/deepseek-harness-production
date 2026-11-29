import type { CredentialStore } from '../token-store.ts';
/**
 * Shared non-secret display facts of one credential.
 */
interface OpenDesignCredentialBase {
    /** User-chosen label so several accounts are distinguishable. */
    alias?: string;
    /** Unix milliseconds the credential was added to the pool. */
    addedAt?: number;
    /** Per-account gateway override; empty means the line's own base URL. */
    baseURL?: string;
}
/**
 * One stored OpenDesign API key.
 *
 * The gateway authenticates with a static key, so there is no refresh token and
 * nothing expires. The key is host-only and never crosses to a browser; the
 * settings card renders the alias and the account row, never this value.
 */
export interface OpenDesignApiKeyCredentials extends OpenDesignCredentialBase {
    /** Present on every record this line writes; absent records predate the marker. */
    kind?: 'api-key';
    /** Host-only bearer key, created in the OpenDesign Cloud console. */
    apiKey: string;
}
/**
 * One account signed in through browser device authorization.
 *
 * The approval issues a pair (upstream issue nexu-io/open-design#8870): a
 * `vela_ctrl_…` control key that reads the control plane (wallet balance and
 * friends) and an `sk-amr-…` runtime key that serves the link gateway. Neither
 * carries a published expiry, so there is no refresh lifecycle here — a revoked
 * key is replaced by signing in again, not refreshed.
 */
export interface OpenDesignOAuthCredentials extends OpenDesignCredentialBase {
    kind: 'oauth';
    /** Control-plane bearer (`vela_ctrl_…`): wallet reads, never chat. */
    controlKey: string;
    /** Link-gateway bearer (`sk-amr-…`): chat and the live catalog. */
    runtimeKey: string;
    /** The account's identity as the approval returned it. */
    user?: {
        id?: string;
        email?: string;
        name?: string;
        plan?: string;
    };
}
export type OpenDesignCredentials = OpenDesignApiKeyCredentials | OpenDesignOAuthCredentials;
/** Whether one credential is a device-flow session rather than a pasted key. */
export declare function isOpenDesignOAuthCredentials(credentials: OpenDesignCredentials): credentials is OpenDesignOAuthCredentials;
/** The chat bearer (`Authorization` value) for one credential. */
export declare function bearerFor(credentials: OpenDesignCredentials): string;
/** The control-plane bearer for one credential, when it has one. */
export declare function controlKeyFor(credentials: OpenDesignCredentials): string | undefined;
/**
 * Stable identity of one key.
 *
 * The console hands the user a bare key and the gateway answers no profile for
 * it, so the key's own digest is the only identity available. It is never
 * written anywhere: it exists to tell two pasted keys apart inside the pool
 * document, and it is not a credential and cannot be used as one.
 */
export declare function credentialsIdentity(credentials: OpenDesignCredentials): string;
/** The user-facing label for one credential, when it states one. */
export declare function credentialsLabel(credentials: OpenDesignCredentials): string | undefined;
/** One catalog entry, as the last successful gateway listing published it. */
export interface OpenDesignCatalogModel {
    id: string;
    name?: string;
    contextWindow?: number;
    maxTokens?: number;
    reasoning?: boolean;
    efforts?: string[];
    input?: string[];
}
/**
 * Everything this line stores besides credentials.
 *
 * `enabledModelIds === null` is "no filter": every known model, including ones
 * a later sync adds. An array is an explicit selection, and an empty one
 * switches every model off. Modelling "all" as null rather than as an explicit
 * all-ids list means a model the service adds later is not silently hidden by a
 * selection made before it existed.
 *
 * The synced catalog lives in this same document (`catalogModels`), so a
 * restart rehydrates it from a local read with no network in the path — the
 * picker never has to wait on the gateway to show what was already discovered.
 */
export interface OpenDesignModelSettings {
    enabled: boolean;
    baseURL: string;
    enabledModelIds: string[] | null;
    catalogModels: OpenDesignCatalogModel[];
    /** Models the route must not advertise even though it still knows them. */
    hiddenModels: string[];
    /**
     * The ids the last successful catalog scan really returned; `null` before one.
     *
     * The PLAN, not the line, decides which models are served, and the ids a scan
     * returns ARE that decision — the gateway listing "supplies the ids this key's
     * plan really serves" (see the sync's own comment in routes.ts). Three states,
     * kept apart on purpose:
     *
     * - `null`: no scan has ever succeeded. Nobody measured anything, so nothing is
     *   filtered on this ground and a fresh install advertises the shipped table.
     * - an array: the union of every id the last successful scan returned. An id
     *   outside it is not served by this plan and is not advertised, unless the user
     *   forced it visible ({@link forceVisibleModels}).
     * - `[]` stays an array for the same reason an empty `enabledModelIds` does: a
     *   measurement that returned nothing must not decay into "never measured",
     *   which would silently re-show every model.
     *
     * A failed scan never clears it — the previous measurement stands rather than a
     * network error switching the filter off.
     */
    servedModelIds: string[] | null;
    /** Ids the user force-shows even though the plan's last scan did not list them. */
    forceVisibleModels: string[];
    /** Per-model context-window override; absent uses the resolved window. */
    contextWindowOverrides: Record<string, number>;
    defaultContextWindow: number;
    defaultMaxTokens: number;
    maxConcurrentRequests: number;
    streamIdleTimeoutMs: number;
}
export interface OpenDesignPreferenceStore {
    status(): OpenDesignModelSettings;
    read(): Promise<OpenDesignModelSettings>;
    update(patch: Partial<OpenDesignModelSettings>): Promise<OpenDesignModelSettings>;
}
export declare function credentialPath(): string;
export declare function modelSettingsPath(): string;
/** Validate one stored credential: a device-flow session or a static API key. */
export declare function parseOpenDesignCredentials(value: unknown): OpenDesignCredentials;
/** Encrypted credential store for the single-key (pre-pool) configuration. */
export declare class FileCredentialStore {
    private readonly filePath;
    private readonly backend;
    constructor(filePath?: string, backend?: CredentialStore<OpenDesignCredentials>);
    path(): string;
    read(): Promise<OpenDesignCredentials | null>;
    write(credentials: OpenDesignCredentials): Promise<void>;
    clear(): Promise<void>;
}
/** Parse one whole settings document. */
export declare function parseOpenDesignModelSettings(value: unknown): OpenDesignModelSettings;
/** The document a fresh install starts from. */
export declare function defaultOpenDesignModelSettings(): OpenDesignModelSettings;
/**
 * Model and connection settings, bound to a JSON file beside the encrypted
 * credential store.
 *
 * The file is written atomically (temp + rename) so a crash mid-write leaves the
 * previous document intact rather than a truncated one that reads as "reset all
 * settings", and writes are SERIALIZED behind one queue so two read→compute→write
 * cycles can never interleave and erase each other's fields. Reads do not queue:
 * see {@link OpenDesignModelSettingsStore.pending}.
 */
export declare class OpenDesignModelSettingsStore implements OpenDesignPreferenceStore {
    private readonly filePath;
    private cached;
    private loadPromise;
    /**
     * Tail of the write queue.
     *
     * Every mutator derives a WHOLE document from the one it read, so two of them in
     * flight at once each erase the other's fields. That is not hypothetical here:
     * the catalog sync is fire-and-forget (`void syncCatalog()` on account add and on
     * a completed sign-in), so it really can land between a selection change's read
     * and its write. Each mutation therefore runs its entire read → compute → write
     * inside one turn of this queue.
     *
     * `read()` stays OUTSIDE the queue on purpose: it is the hot path (every status
     * request, every keystroke-driven checkbox), and waiting behind a write would buy
     * nothing — by the time a queued operation runs, every write queued before it has
     * already landed, so the plain read it performs IS the in-lock read.
     */
    private pending;
    constructor(filePath?: string);
    path(): string;
    status(): OpenDesignModelSettings;
    /**
     * Read the document at activation time, synchronously.
     *
     * Synchronous by contract, so it cannot join the write queue — and it does not
     * need to: it only READS, a rename makes the file either the old or the new
     * document (never a half-written one), and a queued write assigns `cached` after
     * that rename, so a reading taken mid-write is superseded by the write's own.
     */
    readSync(): OpenDesignModelSettings;
    read(): Promise<OpenDesignModelSettings>;
    private load;
    /**
     * Run one operation with exclusive access to the document.
     *
     * The queue's tail never carries a rejection: an operation that throws rejects
     * its OWN caller only, and the tail is flattened to a fulfilled promise right
     * afterwards, so a failed write cannot poison the writes queued behind it.
     */
    private exclusive;
    /** Replace the whole document, queued behind any write already in flight. */
    write(settings: OpenDesignModelSettings): Promise<OpenDesignModelSettings>;
    /**
     * The file half of a write, for callers that ALREADY hold the queue.
     *
     * No public mutator may call another one: awaiting a queued mutator from inside
     * `exclusive` would wait for a queue position behind itself and deadlock. That is
     * why every mutator below composes `read()` with THIS, never with `write()`.
     */
    private writeUnlocked;
    update(patch: Partial<OpenDesignModelSettings>): Promise<OpenDesignModelSettings>;
    /**
     * Record a catalog sync without touching the user's selection.
     *
     * `servedModelIds` is written only when the caller actually measured it: a sync
     * in which every scan failed must leave the previous measurement standing rather
     * than clearing the filter, so `undefined` keeps the stored value while an array
     * (including an empty one) replaces it.
     */
    storeCatalog(models: OpenDesignCatalogModel[], servedModelIds?: string[] | null): Promise<OpenDesignModelSettings>;
    /**
     * Replace the model selection, dropping any forced reveal it excludes.
     *
     * One `read` for both the prune input and the write baseline, so the two cannot
     * disagree: computing the prune outside and then patching would read the document
     * twice, and a forced reveal added in that gap would be recorded and then erased
     * by the second read's snapshot.
     *
     * The prune belongs to the selection rather than to `models/visibility` because
     * the card's only un-tick path is the selection patch: it removes the id from the
     * whitelist and never posts `{visible:false}`, so a forced reveal would otherwise
     * outlive the tick that asked for it. `null` is "no filter" — not a "keep only
     * these" statement — so it prunes nothing.
     */
    selectModels(ids: string[] | null): Promise<OpenDesignModelSettings>;
    /** Store or clear (null) one model's context-window override. */
    setContextWindowOverride(model: string, contextWindow: number | null): Promise<OpenDesignModelSettings>;
}
export {};
//# sourceMappingURL=token-store.d.ts.map