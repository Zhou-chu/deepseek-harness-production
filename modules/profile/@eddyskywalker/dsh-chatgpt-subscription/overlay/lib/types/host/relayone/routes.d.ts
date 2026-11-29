import type { Context } from '@deepseek-ai/cordis';
import { type RelayOneStatusDto } from '../../shared/relayone-contracts.ts';
import { RelayOneCatalogManager } from './catalog-manager.ts';
import { RelayOneCredentialStore, RelayOneSettingsStore } from './token-store.ts';
import { type RelayOneQuotaReader } from './quota.ts';
export interface RelayOneRouteOptions {
    quota?: RelayOneQuotaReader;
    serving?: boolean | (() => boolean);
    conflict?: string | null | (() => string | null);
}
/** Local-first status; the network refresh begins behind the answer. */
export declare function getRelayOneWebStatus(store: RelayOneCredentialStore, settingsStore: RelayOneSettingsStore, catalog: RelayOneCatalogManager, options?: RelayOneRouteOptions): Promise<RelayOneStatusDto>;
/** Route table mirrored by src/client/relayone/api.ts. */
export declare function registerRelayOneRoutes(ctx: Context, store: RelayOneCredentialStore, settingsStore: RelayOneSettingsStore, catalog: RelayOneCatalogManager, options?: RelayOneRouteOptions): () => void;
/** Startup warm-up is deliberately fire-and-forget in the plugin entry. */
export declare function warmRelayOneCatalogOnStartup(catalog: RelayOneCatalogManager): Promise<void>;
//# sourceMappingURL=routes.d.ts.map