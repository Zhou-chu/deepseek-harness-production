/**
 * The live model catalogue: one ACP session, read once, then cached.
 *
 * The catalogue is not a property of this plugin - it is a property of the
 * account signed in to the official CLI, and it changes when Google changes a
 * plan. So it is read from the server, never shipped as a table, and the read
 * itself is cheap: `initialize` + `session/new` on a throwaway process, then the
 * process is closed.
 *
 * Two rules follow from that, and both matter more than they look:
 *
 * - **A cold start must not wait on the network.** The last successful listing is
 *   persisted and rehydrated first; the refresh runs behind it. A picker that
 *   blocks for twenty seconds because Google is slow is a picker that looks
 *   broken.
 * - **A failed refresh is not a failed line.** If the agent cannot be reached,
 *   the cached listing still answers, and the card says the listing is stale
 *   rather than pretending the account has no models.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/catalog
 */
import type { AcpClient } from './acp-client.ts';
import { AcpClient as Client } from './acp-client.ts';
import type { AntigravityAcpModelDto } from '../../shared/antigravity-acp-contracts.ts';
import type { AcpLaunch } from './adapter.ts';
/**
 * How long a live listing is trusted before a background refresh replaces it.
 *
 * Fifteen minutes, the same value the Codex line uses, because one refresh is not
 * cheap: it spawns the whole `agy` process (244 MB in the reference report) to
 * read one `session/new`. The card polls this listing on every render, so a
 * short TTL turned a model picker into a process spawner every minute. A plan
 * change is rare and the card's own refresh button - `read({ force: true })` -
 * is what a user reaches for when it happens.
 */
export declare const CATALOG_TTL_MS: number;
/** A failed cold read is retried at most once per window unless explicitly forced. */
export declare const CATALOG_FAILURE_TTL_MS: number;
/** Budget for one catalogue read; a hung agent must not hold the picker. */
export declare const CATALOG_TIMEOUT_MS = 20000;
/** One read's result. */
export interface AcpCatalogRead {
    models: AntigravityAcpModelDto[];
    /** Subscription tier the server reported, when it reported one. */
    tier?: {
        id: string;
        name: string;
    };
    /** Whether this came from the persisted snapshot rather than a live session. */
    fromSnapshot: boolean;
    /** Unix milliseconds this listing was produced. */
    fetchedAt: number;
}
/** The reader, with the cache it maintains. */
export declare class AcpCatalog {
    private readonly resolveLaunch;
    private readonly spawnClient;
    private readonly scope;
    private readonly now;
    private cached;
    private failedAt;
    private inflight;
    private readonly snapshotName;
    /**
     * @param resolveLaunch - Resolves the executable for a read.
     * @param spawnClient - Test seam for the protocol client.
     * @param scope - Credential/plan scope folded into the snapshot file name.
     * @param now - Clock seam.
     */
    constructor(resolveLaunch: () => Promise<AcpLaunch>, spawnClient: (launch: AcpLaunch) => AcpClient, scope?: string, now?: () => number);
    /** The listing without touching the network: what the picker renders first. */
    rehydrate(): Promise<AcpCatalogRead | undefined>;
    /**
     * Read the live listing, or answer from cache while a refresh runs.
     *
     * @param options - `force` bypasses the TTL; `signal` cancels the read.
     * @returns The best listing available, or undefined when nothing has ever been read.
     */
    read(options?: {
        force?: boolean;
        signal?: AbortSignal;
    }): Promise<AcpCatalogRead | undefined>;
    /** Discard the in-memory listing; the next read rehydrates from disk. */
    invalidate(): void;
    private refresh;
}
/**
 * Read one catalogue from a connected agent.
 *
 * ACP publishes the model list twice - as `availableModels` (tier ids) and as a
 * `model` config option (base ids) - and the thinking ladder as a separate
 * `thought_level` option. The three are reconciled here rather than in three
 * call sites; see {@link collapseModels}.
 *
 * @param client - A freshly spawned client.
 * @param signal - Cancellation.
 * @returns Collapsed models and the tier the server reported.
 */
export declare function readCatalogFrom(client: AcpClient, signal?: AbortSignal): Promise<{
    models: AntigravityAcpModelDto[];
    tier?: {
        id: string;
        name: string;
    };
}>;
export { Client };
//# sourceMappingURL=catalog.d.ts.map