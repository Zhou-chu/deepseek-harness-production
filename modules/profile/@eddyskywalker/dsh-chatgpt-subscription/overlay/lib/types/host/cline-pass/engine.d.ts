/**
 * The Cline Pass engine: ordinary model checks, account verification, catalog
 * reads and streaming transport. Cline owns model routing; no client-supplied
 * upstream pin or provider-options field is added to a request.
 *
 * @module dsh-chatgpt-subscription/cline-pass-engine
 */
import { LlmError } from '@deepseek-ai/dsh-llm';
import { type ClinePassGatewayCatalog } from './client.ts';
import { type ClinePassCatalogScan } from './types.ts';
import type { ClinePassStore } from './store.ts';
import type { ClinePassAccountPool } from './account-pool.ts';
/** One resolved account, as the engine hands it to a request. */
export interface ClinePassAccount {
    id: string;
    name: string;
    key: string;
    baseURL: string;
}
export interface ClinePassEngineOptions {
    fetchFn: typeof fetch;
    /** Controlled/diagnostic fetch used only for live chat streams; defaults to fetchFn. */
    streamFetchFn?: typeof fetch;
    accountPool: ClinePassAccountPool;
    store: ClinePassStore;
    /** The route's default gateway, used when an account names none. */
    baseURL(): string;
    logger?: {
        warn(message: string, ...args: unknown[]): void;
    };
}
/** All methods are safe to call while the pool is serving live traffic. */
export declare class ClinePassEngine {
    private readonly options;
    constructor(options: ClinePassEngineOptions);
    private get fetchFn();
    private get store();
    /** The account a request would use right now, without consuming a rotation slot. */
    resolveAccount(exclude?: ReadonlySet<string>): Promise<ClinePassAccount>;
    /** Send one small, automatically routed request and report what served it. */
    test(model: string, { signal }?: {
        signal?: AbortSignal;
    }): Promise<{
        ok: boolean;
        ms: number;
        model: string;
        error: string;
        actual: string;
        actualName: string;
        pipeline: string;
        canonicalSlug: string;
        account: string;
        content: string;
        plan: string;
        fingerprint: string;
        anonymous: boolean;
        warnings: string[];
    }>;
    /**
     * Check one account key against the gateway with a single small request.
     *
     * A key that authenticates but whose model still errors (a reasoning model
     * burning `max_tokens` into an empty completion, for example) counts as
     * authorized: only a real authentication failure is reported as one.
     */
    testAccount({ key, baseURL, model, signal, timeoutMs, }: {
        key: string;
        baseURL?: string;
        model: string;
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<{
        ok: boolean;
        authorized: boolean;
        ms: number;
        model: string;
        error: string;
    }>;
    /** Refresh the gateway's own catalog: ids plus published metadata. */
    gatewayCatalog({ signal, timeoutMs }?: {
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<ClinePassGatewayCatalog>;
    /** Refresh the official subscription model list. */
    officialModels({ signal }?: {
        signal?: AbortSignal;
    }): Promise<ClinePassCatalogScan>;
    /** Open one chat stream for the adapter; transport only. */
    openStream(account: ClinePassAccount, body: Record<string, unknown>, signal?: AbortSignal): Promise<Response>;
    /** Raise the engine's own error for a request that has no usable account. */
    noAccountError(error: unknown): LlmError;
}
//# sourceMappingURL=engine.d.ts.map