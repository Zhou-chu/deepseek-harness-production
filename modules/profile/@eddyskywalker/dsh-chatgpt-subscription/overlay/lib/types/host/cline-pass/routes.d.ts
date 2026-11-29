/**
 * The Cline Pass settings API.
 *
 * The surface is the same one every sibling line exposes — status, accounts,
 * models — plus an ordinary model test, the official quota reading and the
 * in-process request history. Upstream routing is owned by Cline.
 *
 * A status read never waits on Cline: it answers the cached quota snapshot and,
 * when that snapshot is missing or older than the line's TTL, schedules one
 * refresh behind the answer. The explicit refresh action still runs now, but
 * through the same single flight, so the two cannot fan out twice at once.
 *
 * @module dsh-chatgpt-subscription/cline-pass-routes
 */
import type { Context } from '@deepseek-ai/cordis';
import { QuotaRefresh } from '../common/quota-refresh.ts';
import type { ClinePassAccountPool } from './account-pool.ts';
import type { ClinePassEngine } from './engine.ts';
import type { ClinePassStore } from './store.ts';
import type { ClinePassLoginManager } from './oauth.ts';
import { type ClinePassModelSettingsStore } from './token-store.ts';
import { openPlatformBrowser } from '../step-code/routes.ts';
import { type ClinePassWebStatus } from '../../shared/cline-pass-contracts.ts';
/**
 * How long a quota snapshot may answer a status read before it is re-read.
 *
 * The card polls status, so this is what keeps the meters moving without a
 * per-poll upstream call: a stale snapshot answers now and is replaced behind
 * the answer.
 */
export declare const CLINE_PASS_QUOTA_TTL_MS: number;
export interface ClinePassRouteOptions {
    settings: ClinePassModelSettingsStore;
    accountPool: ClinePassAccountPool;
    store: ClinePassStore;
    engine: ClinePassEngine;
    /** Proxy-aware fetch for account verification and quota reads. */
    fetchFn: typeof fetch;
    /** Device-code sign-in state, when the composition installed one. */
    login?: ClinePassLoginManager;
    /**
     * Browser opener for `/login/start`; defaults to a no-op because the settings
     * card opens the verification URL itself via `window.open`.
     */
    openBrowser?: (url: string) => void;
    serving(): boolean;
    conflict(): string | null;
    /**
     * How old a cached quota snapshot may get before a status read refreshes it
     * behind the answer; defaults to {@link CLINE_PASS_QUOTA_TTL_MS}.
     */
    quotaTtlMs?: number;
}
/** Named browser opener for deployments that want the host to launch the verification URL. */
export declare const openClinePassBrowser: typeof openPlatformBrowser;
/**
 * Assemble the whole status payload the Cline Pass tab renders.
 *
 * `quotaRefresh` is the single flight the caller refreshes through, when it has
 * one: passing it is what lets the answer say a refresh is still running behind
 * it. A caller that only reads (the management tools are one) omits it and gets
 * the cache alone, which keeps a tool call from spending the line's quota reads.
 */
export declare function getClinePassWebStatus(options: ClinePassRouteOptions, quotaRefresh?: QuotaRefresh): Promise<ClinePassWebStatus>;
/** The route table, exported so the client and this file can be checked against each other. */
export declare const CLINE_PASS_ROUTES: {
    readonly status: "GET";
    readonly settings: "POST";
    readonly accounts: "GET|POST";
    readonly 'login/start': "POST";
    readonly 'login/status': "GET";
    readonly 'login/cancel': "POST";
    readonly models: "GET|POST";
    readonly 'models/test': "POST";
    readonly 'models/visibility': "POST";
    readonly 'models/visibility-all': "POST";
    readonly 'models/context-window': "POST";
    readonly 'catalog/refresh': "POST";
    readonly 'catalog/search': "GET";
    readonly 'catalog/add': "POST";
    readonly usage: "GET|POST";
    readonly history: "GET";
};
/**
 * Register the Cline Pass settings API under `/cline-pass/api`.
 *
 * Registered unconditionally: the card is how a user adds their first key, so
 * gating it on winning the route would leave a contested id with no way to
 * configure it at all.
 */
export declare function registerClinePassRoutes(ctx: Context, options: ClinePassRouteOptions): () => void;
//# sourceMappingURL=routes.d.ts.map