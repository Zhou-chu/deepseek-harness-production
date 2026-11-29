import type { RelayOneCatalogDto } from '../../shared/relayone-contracts.ts';
import { type RelayOneModelEntry } from './model-catalog.ts';
import { type RelayOneCredentialStore } from './token-store.ts';
export interface RelayOneCatalogSnapshot {
    entries: readonly RelayOneModelEntry[];
    fetchedAt: number | null;
    error: string | null;
    state: RelayOneCatalogDto['state'];
    credentialScope: string | null;
}
export interface RelayOneCatalogManagerOptions {
    fetchFn?: typeof fetch;
    now?: () => number;
    ttlMs?: number;
    onChanged?: (entries: readonly RelayOneModelEntry[]) => void;
}
/** Live, credential-scoped model catalog with local-first rehydration. */
export declare class RelayOneCatalogManager {
    private readonly store;
    private readonly fetchFn;
    private readonly now;
    private readonly ttlMs;
    private readonly onChanged;
    private entries;
    private fetchedAt;
    private error;
    private state;
    private credentialScope;
    private warmedScope;
    private warming;
    private refreshing;
    private refreshScope;
    private epoch;
    constructor(store: RelayOneCredentialStore, options?: RelayOneCatalogManagerOptions);
    snapshot(): RelayOneCatalogSnapshot;
    dto(): RelayOneCatalogDto;
    reset(): void;
    /** Local disk only. Returns the post-rehydration fingerprint, never the pre-warm one. */
    warm(): Promise<string>;
    startRefresh(force?: boolean): void;
    /** Network refresh, deduplicated per credential. Never waits in warm(). */
    refresh(force?: boolean): Promise<boolean>;
}
//# sourceMappingURL=catalog-manager.d.ts.map