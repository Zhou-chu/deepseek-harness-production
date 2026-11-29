/**
 * Where the account-pool storage choice is remembered between restarts.
 *
 * The profile's `poolStorage` is the deployment's default, and the settings card
 * writes the operator's own answer here instead of rewriting `cordis.yml`: that
 * file is the harness composition, and a card that edited it would be rewriting
 * the deployment to change a preference. The document lives beside the plugin's
 * other storage under the harness home, is written atomically, validated with the
 * same schema machinery as the preferences, and — because it stores `null` until
 * somebody chooses — the profile's value keeps winning until a card actually says
 * otherwise.
 * @module dsh-chatgpt-subscription/pool-storage-settings
 */
import type { PoolStorageMode } from '../../shared/contracts.ts';
/** Where the card's choice is kept. */
export declare function poolStorageSettingsPath(): string;
/** The choice the settings card writes, and the pools read. */
export declare class PoolStorageSettings {
    private readonly store;
    constructor(filePath?: string);
    /** Load the document once; a missing or corrupt one counts as "nothing chosen". */
    hydrate(): Promise<void>;
    /** The chosen mode, or `null` while the profile's value stands. */
    chosen(): PoolStorageMode | null;
    /**
     * The mode to use: the card's choice, else the profile's value, else the default.
     *
     * @param configured - `poolStorage` from the profile, when it carries one.
     */
    effective(configured?: PoolStorageMode): PoolStorageMode;
    /**
     * Persist one choice and tell the pools to resolve their backend again.
     *
     * The announcement is part of the write rather than the route's job: a caller
     * that stores a mode without invalidating the caches would leave every pool on
     * the old store until the host restarted, which is the one failure this whole
     * option exists to avoid — reading and writing in different places.
     */
    update(mode: PoolStorageMode): Promise<void>;
}
//# sourceMappingURL=pool-storage-settings.d.ts.map