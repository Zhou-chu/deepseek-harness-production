import { type ClinePassAccountAction, type ClinePassAuthResult, type ClinePassCatalogAddResultDto, type ClinePassCatalogSearchItemDto, type ClinePassHistoryRowDto, type ClinePassLoginFlowDto, type ClinePassSettingsUpdateDto, type ClinePassTestResultDto, type ClinePassUsageDto, type ClinePassWebStatus } from '../../shared/cline-pass-contracts.ts';
/** One gateway-catalog search hit, as the card renders it. */
export type ClinePassCatalogSearchItem = ClinePassCatalogSearchItemDto;
/**
 * Whether the host is refreshing the quota behind this answer.
 *
 * The field is optional by contract, because a host built before it existed
 * answers without it. Every caller only ever compares it to `true`, so "absent"
 * and "false" read the same — nothing is in flight — and a stale host degrades to
 * plain polling instead of crashing. Kept as one reader so that convention lives
 * in a single place rather than being re-derived at each call site.
 */
export declare function quotaRefreshingOf(status: ClinePassWebStatus): boolean;
/**
 * The Cline Pass settings API, as the card uses it.
 *
 * Deliberately the same envelope and the same fetch shape every other provider
 * section uses, so the shared account-pool card and this helper read alike.
 */
export declare class ClinePassApi {
    /**
     * One status read.
     *
     * A plain call is the GET the first paint, the 60 s poll and the composer
     * badge use: it is cheap and never fans out one upstream request per account.
     * `refresh` is the forced path — the same POST /usage the card's own button
     * drives — and the host answers it with `{ usage, status }`; only the status
     * half is returned, because every caller renders a status card rather than the
     * raw quota payload.
     */
    status(refresh?: boolean): Promise<ClinePassWebStatus>;
    updateSettings(patch: ClinePassSettingsUpdateDto): Promise<ClinePassWebStatus>;
    accountAction(action: ClinePassAccountAction, body?: {
        accountId?: string;
        alias?: string;
        strategy?: string;
        apiKey?: string;
        baseURL?: string;
    }): Promise<ClinePassWebStatus>;
    /** Verify a key without storing it; the host answers the verdict directly. */
    testKey(body: {
        apiKey?: string;
        accountId?: string;
        baseURL?: string;
    }): Promise<ClinePassAuthResult>;
    /** Start the Cline device-code sign-in. */
    startLogin(): Promise<ClinePassLoginFlowDto>;
    /** One poll of the pending sign-in; the host throttles it to WorkOS's interval. */
    loginStatus(id: string): Promise<ClinePassLoginFlowDto>;
    cancelLogin(id: string): Promise<{
        cancelled: boolean;
    }>;
    setEnabledModels(enabledModelIds: string[] | null): Promise<ClinePassWebStatus>;
    setContextWindow(model: string, contextWindow: number | null): Promise<ClinePassWebStatus>;
    test(model: string): Promise<{
        result: ClinePassTestResultDto;
        status: ClinePassWebStatus;
    }>;
    setVisibility(model: string, visible: boolean): Promise<ClinePassWebStatus>;
    setVisibilityAll(mode: 'all' | 'none' | 'invert'): Promise<ClinePassWebStatus>;
    refreshCatalog(): Promise<{
        added: string[];
        sources: string[];
        status: ClinePassWebStatus;
    }>;
    searchCatalog(query: string): Promise<{
        results: ClinePassCatalogSearchItem[];
    }>;
    /**
     * Add one search hit.
     *
     * A marketplace id is billed against the Cline Credits balance, so the host
     * refuses it until the caller acknowledges that (`acknowledgeBilling`).
     */
    addCatalogModel(model: string, acknowledgeBilling?: boolean): Promise<ClinePassCatalogAddResultDto>;
    readUsage(): Promise<{
        usage: ClinePassUsageDto;
        status: ClinePassWebStatus;
    }>;
    history(limit?: number, model?: string): Promise<{
        total: number;
        entries: ClinePassHistoryRowDto[];
    }>;
}
//# sourceMappingURL=api.d.ts.map