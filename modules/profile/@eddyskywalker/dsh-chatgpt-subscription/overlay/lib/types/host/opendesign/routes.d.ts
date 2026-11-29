/**
 * The OpenDesign settings API.
 *
 * The surface is the one every sibling line exposes — status, accounts, models —
 * plus the controls this line genuinely has: device-authorization sign-in, an
 * explicit catalog sync, and the plan/credit read an OAuth account's control
 * key can make (`/wallet/balance` and `/billing/summary`).
 *
 * Reads never trigger an upstream call; the catalog is synced by its own action
 * and behind a successful sign-in, and plan/credits are refreshed by the usage
 * action (the settings card fires it once when it opens).
 *
 * @module dsh-chatgpt-subscription/opendesign-routes
 */
import type { Context } from '@deepseek-ai/cordis';
import type { OpenDesignAccountPool } from './account-pool.ts';
import { type OpenDesignModelSettingsStore } from './token-store.ts';
import type { OpenDesignLoginManager } from './oauth.ts';
import { openPlatformBrowser } from '../step-code/routes.ts';
import { type OpenDesignUsageAccountDto, type OpenDesignWebStatus } from '../../shared/opendesign-contracts.ts';
export interface OpenDesignRouteOptions {
    settings: OpenDesignModelSettingsStore;
    accountPool: OpenDesignAccountPool;
    /** Proxy-aware fetch for account verification, quota reads and catalog syncs. */
    fetchFn: typeof fetch;
    /** Device-authorization sign-in state, when the composition installed one. */
    login?: OpenDesignLoginManager;
    /**
     * Browser opener for `/login/start`; defaults to a no-op because the settings
     * card opens the activation URL itself via `window.open`.
     */
    openBrowser?: (url: string) => void;
    serving(): boolean;
    conflict(): string | null;
}
/** Named browser opener for deployments that want the host to launch the activation URL. */
export declare const openOpenDesignBrowser: typeof openPlatformBrowser;
/**
 * Latest wallet readings, in-process only.
 *
 * A reading is a snapshot, not a stream: a restart starts blank rather than
 * serving a stale figure as if fresh, and a failed refresh keeps the previous
 * one with its error attached (the card shows both).
 */
interface UsageStore {
    readings: Map<string, OpenDesignUsageAccountDto>;
    fetchedAt: number;
}
/** Assemble the whole status payload the OpenDesign tab renders. */
export declare function getOpenDesignWebStatus(options: OpenDesignRouteOptions, usageStore?: UsageStore): Promise<OpenDesignWebStatus>;
/** The route table, exported so the client and this file can be checked against each other. */
export declare const OPENDESIGN_ROUTES: {
    readonly status: "GET";
    readonly settings: "POST";
    readonly accounts: "GET|POST";
    readonly 'login/start': "POST";
    readonly 'login/status': "GET";
    readonly 'login/cancel': "POST";
    readonly models: "GET|POST";
    readonly 'models/visibility': "POST";
    readonly 'models/visibility-all': "POST";
    readonly 'models/context-window': "POST";
    readonly 'catalog/refresh': "POST";
    readonly usage: "GET|POST";
};
/**
 * Register the OpenDesign settings API under `/opendesign/api`.
 *
 * Registered unconditionally: the card is how a user adds their first key, so
 * gating it on winning the route would leave a contested id with no way to
 * configure it at all.
 */
export declare function registerOpenDesignRoutes(ctx: Context, options: OpenDesignRouteOptions): () => void;
export {};
//# sourceMappingURL=routes.d.ts.map