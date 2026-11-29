import type { CredentialStore } from '../token-store.ts';
/**
 * One stored Cline Pass API key.
 *
 * The gateway authenticates with a static key rather than the rotating OAuth
 * pair most lines in this plugin store, so there is no refresh token and nothing
 * expires. The key is host-only and never crosses to a browser; the settings
 * card renders the alias and the account row, never this value.
 */
interface ClinePassCredentialBase {
    /** User-chosen label so several accounts are distinguishable. */
    alias?: string;
    /** Unix milliseconds the credential was added to the pool. */
    addedAt?: number;
    /** Per-account gateway override; empty means the line's own base URL. */
    baseURL?: string;
}
/**
 * A static API key, the shape the standalone `dsh-cline-pass` plugin used.
 *
 * Kept as a fallback: the official clients now sign in with WorkOS OAuth, but
 * existing users may still hold a key, and a key has no refresh lifecycle.
 */
export interface ClinePassApiKeyCredentials extends ClinePassCredentialBase {
    /** Absent on records written before the OAuth path existed. */
    kind?: 'api-key';
    /** Host-only bearer key. */
    apiKey: string;
}
/**
 * One Cline account signed in through WorkOS device authorization.
 *
 * `access` is the raw WorkOS access token; the wire bearer is
 * `workos:<access>` (Cline's own clients add that prefix). `refresh` rotates on
 * every refresh, so it is persisted before the new access token is used.
 */
export interface ClinePassOAuthCredentials extends ClinePassCredentialBase {
    kind: 'oauth';
    access: string;
    refresh: string;
    /** Unix milliseconds the access token expires. */
    expires: number;
    /** Cline's stable user id, when the token registration returned one. */
    accountId?: string;
    email?: string;
    name?: string;
    metadata?: Record<string, unknown>;
}
export type ClinePassCredentials = ClinePassOAuthCredentials | ClinePassApiKeyCredentials;
/** Cline's own clients send OAuth access tokens with this prefix. */
export declare const CLINE_WORKOS_TOKEN_PREFIX = "workos:";
/** Whether one credential is an OAuth session rather than a static key. */
export declare function isOAuthCredentials(credentials: ClinePassCredentials): credentials is ClinePassOAuthCredentials;
/** The `Authorization: Bearer` value for one credential. */
export declare function bearerFor(credentials: ClinePassCredentials): string;
/** Stable identity two credentials share when they are the same Cline account. */
export declare function credentialsIdentity(credentials: ClinePassCredentials): string;
/** Unix milliseconds the credential expires, when it has an expiry. */
export declare function credentialsExpiresAt(credentials: ClinePassCredentials): number | undefined;
/** The user-facing label for one credential, when it states one. */
export declare function credentialsLabel(credentials: ClinePassCredentials): string | undefined;
/** Decode a JWT's `exp` claim, without trusting anything else in it. */
export declare function jwtExpiryMs(token: string): number | undefined;
/** One catalog entry, as the last successful scan published it. */
export interface ClinePassCatalogModel {
    id: string;
    name?: string;
    contextWindow?: number;
    maxTokens?: number;
    reasoning?: boolean;
    input?: string[];
    efforts?: string[];
    /**
     * Where this row came from. Missing means a legacy row: `cline-pass/*`
     * counts as the official subscription list, anything else as gateway-only.
     */
    origin?: 'official' | 'custom' | 'gateway';
}
/** Whether a catalog row belongs in the compact, built-in + official + added list. */
export declare function isListedClinePassCatalogModel(model: ClinePassCatalogModel): boolean;
/** The catalog rows to display/advertise, never the whole gateway search index. */
export declare function listedClinePassCatalogModels(settings: {
    catalogModels: ClinePassCatalogModel[];
}): ClinePassCatalogModel[];
/**
 * Everything this line stores besides credentials.
 *
 * `enabledModelIds === null` is "no filter": every catalogued model, including
 * ones a later scan adds. An array is an explicit selection, and an empty one
 * switches every model off. Modelling "all" as null rather than as an explicit
 * all-ids list means a model the service adds later is not silently hidden by a
 * selection made before it existed.
 */
export interface ClinePassModelSettings {
    enabled: boolean;
    baseURL: string;
    enabledModelIds: string[] | null;
    catalogModels: ClinePassCatalogModel[];
    /** Models the route must not advertise even though it still knows them. */
    hiddenModels: string[];
    /** Per-model context-window override; absent uses the published window. */
    contextWindowOverrides: Record<string, number>;
    defaultContextWindow: number;
    defaultMaxTokens: number;
    maxConcurrentRequests: number;
    streamIdleTimeoutMs: number;
    historyLimit: number;
    exposeCatalog: boolean;
    /** Whether the `cline_pass_*` tools are registered on the next start. */
    exposeTools: boolean;
}
export interface ClinePassPreferenceStore {
    status(): ClinePassModelSettings;
    read(): Promise<ClinePassModelSettings>;
    update(patch: Partial<ClinePassModelSettings>): Promise<ClinePassModelSettings>;
}
export declare function credentialPath(): string;
export declare function modelSettingsPath(): string;
/** Validate one stored credential: an OAuth session or a static API key. */
export declare function parseClinePassCredentials(value: unknown): ClinePassCredentials;
/** Encrypted credential store for the single-key (pre-pool) configuration. */
export declare class FileCredentialStore {
    private readonly filePath;
    private readonly backend;
    constructor(filePath?: string, backend?: CredentialStore<ClinePassCredentials>);
    path(): string;
    read(): Promise<ClinePassCredentials | null>;
    write(credentials: ClinePassCredentials): Promise<void>;
    clear(): Promise<void>;
}
/** Parse one whole settings document. */
export declare function parseClinePassModelSettings(value: unknown): ClinePassModelSettings;
/** The document a fresh install starts from. */
export declare function defaultClinePassModelSettings(): ClinePassModelSettings;
/**
 * Model and routing settings, bound to a JSON file beside the encrypted
 * credential store.
 *
 * The file is written atomically (temp + rename) so a crash mid-write leaves the
 * previous document intact rather than a truncated one that reads as "reset all
 * settings".
 */
export declare class ClinePassModelSettingsStore implements ClinePassPreferenceStore {
    private readonly filePath;
    private cached;
    private loadPromise;
    constructor(filePath?: string);
    path(): string;
    status(): ClinePassModelSettings;
    /**
     * Read the document at activation time, synchronously.
     *
     * The line has to decide whether to register its management tools before
     * `apply()` returns: a tool list snapshotted by a running Session would not
     * see a registration that landed a tick later. The file is small and plain
     * JSON (only credentials are encrypted), so one sync read is the honest
     * trade.
     */
    readSync(): ClinePassModelSettings;
    read(): Promise<ClinePassModelSettings>;
    private load;
    write(settings: ClinePassModelSettings): Promise<ClinePassModelSettings>;
    update(patch: Partial<ClinePassModelSettings>): Promise<ClinePassModelSettings>;
    /** Record a catalog sync without touching the user's selection. */
    storeCatalog(models: ClinePassCatalogModel[]): Promise<ClinePassModelSettings>;
    /** Store or clear (null) one model's context-window override. */
    setContextWindowOverride(model: string, contextWindow: number | null): Promise<ClinePassModelSettings>;
}
export {};
//# sourceMappingURL=token-store.d.ts.map