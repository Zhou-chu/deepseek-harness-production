import type { Context } from '@deepseek-ai/cordis';
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment';
import { type ProviderRouteClaim } from '../common/provider-route.ts';
import { OpenDesignAccountPool } from './account-pool.ts';
import { OpenDesignAdapter } from './adapter.ts';
import { OpenDesignLoginManager } from './oauth.ts';
import { OPENDESIGN_ROUTES } from './routes.ts';
import { OpenDesignModelSettingsStore, type OpenDesignModelSettings } from './token-store.ts';
import type { HubSummarySource } from '../hub-overview.ts';
export interface OpenDesignLineOptions {
    /** Proxy-aware fetch that routes and catalog syncs use. */
    fetchFn: typeof fetch;
    /** Controlled/diagnostic fetch that live adapter chat streams use; defaults to fetchFn. */
    modelFetchFn?: typeof fetch;
    /** Durable attachment service, for image input. */
    attachments?: Pick<AttachmentStore, 'readImage' | 'readImageRequest'>;
}
export interface OpenDesignLine {
    adapter: OpenDesignAdapter;
    modelSettings: OpenDesignModelSettingsStore;
    accountPool: OpenDesignAccountPool;
    login: OpenDesignLoginManager;
    claim: ProviderRouteClaim;
    disposeRoutes: () => void;
    /** Owner overview card source, read from local snapshots only. */
    hubSource: HubSummarySource;
    /** Release every registration this line made. */
    dispose(): void;
}
/** Every id the line knows: the shipped table plus the synced live catalog. */
export declare function openDesignKnownModelIds(settings: OpenDesignModelSettings): string[];
/**
 * Every id the line advertises right now — THE one visibility rule.
 *
 * The adapter (what the picker is offered), the status route (what each checklist
 * row reports as checked) and the hub card (how many models the line advertises)
 * all read this function and nothing else. Three private copies is how the hub
 * card ended up counting models the picker refused to show, which is exactly the
 * contradiction this rule exists to make impossible.
 *
 * Three layers, applied in this order:
 *
 * 1. the user's hidden list;
 * 2. the user's tick list — unset means every known model, an explicit `[]` means
 *    everything off (the tick list and the shipped table speak the same wire ids,
 *    so a cold-start intersection cannot empty the picker);
 * 3. the PLAN, once somebody measured it: an id the last successful scan did not
 *    list is not served, and only a forced reveal (`forceVisibleModels`) keeps it.
 *    Before that first scan `servedModelIds` is `null` and this layer hides
 *    nothing — an unmeasured plan is not a denial.
 */
export declare function openDesignVisibleModelIds(settings: OpenDesignModelSettings): string[];
/**
 * Build the line.
 * @param ctx - host plugin context (owns `llm` and `webServer`).
 * @param options - the proxy-aware fetch and the attachment reader.
 */
export declare function createOpenDesignLine(ctx: Context, options: OpenDesignLineOptions): OpenDesignLine;
export { OPENDESIGN_ROUTES };
//# sourceMappingURL=line.d.ts.map