/**
 * The Cline Pass line, assembled in one place.
 *
 * `src/index.ts` calls {@link createClinePassLine} beside the other lines and
 * appends the returned claim, route disposer, hub source and exports. Everything
 * this line owns — stores, pool, engine, adapter, routes, optional tools — is
 * constructed here, so the integration touches no sibling line's behaviour.
 *
 * @module dsh-chatgpt-subscription/cline-pass-line
 */
import type { Context } from '@deepseek-ai/cordis';
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment';
import { type ProviderRouteClaim } from '../common/provider-route.ts';
import { ClinePassAccountPool } from './account-pool.ts';
import { ClinePassAdapter } from './adapter.ts';
import { ClinePassEngine } from './engine.ts';
import { CLINE_PASS_ROUTES } from './routes.ts';
import { type ClinePassStore } from './store.ts';
import { ClinePassModelSettingsStore, type ClinePassModelSettings } from './token-store.ts';
import type { HubSummarySource } from '../hub-overview.ts';
export interface ClinePassLineOptions {
    /** Proxy-aware fetch that routes, OAuth, quota reads and catalog sync use. */
    fetchFn: typeof fetch;
    /** Controlled/diagnostic fetch that live adapter chat streams use; defaults to fetchFn. */
    modelFetchFn?: typeof fetch;
    /** Durable attachment service, for image input. */
    attachments?: Pick<AttachmentStore, 'readImage' | 'readImageRequest'>;
    /** Test seam: skip tools even when the stored settings ask for them. */
    disableTools?: boolean;
}
export interface ClinePassLine {
    adapter: ClinePassAdapter;
    engine: ClinePassEngine;
    store: ClinePassStore;
    modelSettings: ClinePassModelSettingsStore;
    accountPool: ClinePassAccountPool;
    claim: ProviderRouteClaim;
    disposeRoutes: () => void;
    /** Owner overview card source, read from local snapshots only. */
    hubSource: HubSummarySource;
    /** Release every registration this line made. */
    dispose(): void;
}
/** Every id the line knows, before the visibility selection is applied. */
export declare function clinePassKnownModelIds(settings: ClinePassModelSettings, _catalogIds?: readonly string[]): string[];
/** Every id the line advertises right now. */
export declare function clinePassVisibleModelIds(settings: ClinePassModelSettings, catalogIds: readonly string[]): string[];
/**
 * Build the line.
 * @param ctx - host plugin context (owns `llm`, `webServer` and `tools`).
 * @param options - the proxy-aware fetch and the attachment reader.
 */
export declare function createClinePassLine(ctx: Context, options: ClinePassLineOptions): ClinePassLine;
export { CLINE_PASS_ROUTES };
//# sourceMappingURL=line.d.ts.map