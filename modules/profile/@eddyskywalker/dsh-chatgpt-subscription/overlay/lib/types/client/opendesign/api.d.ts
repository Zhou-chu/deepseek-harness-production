import { type OpenDesignAccountAction, type OpenDesignAuthResult, type OpenDesignLoginFlowDto, type OpenDesignSettingsUpdateDto, type OpenDesignUsageDto, type OpenDesignWebStatus } from '../../shared/opendesign-contracts.ts';
/**
 * The OpenDesign settings API, as the card uses it.
 *
 * Deliberately the same envelope and the same fetch shape every other provider
 * section uses, so the shared account-pool card and this helper read alike.
 */
export declare class OpenDesignApi {
    status(): Promise<OpenDesignWebStatus>;
    updateSettings(patch: OpenDesignSettingsUpdateDto): Promise<OpenDesignWebStatus>;
    accountAction(action: OpenDesignAccountAction, body?: {
        accountId?: string;
        alias?: string;
        strategy?: string;
        apiKey?: string;
        baseURL?: string;
    }): Promise<OpenDesignWebStatus>;
    /** Verify a key without storing it; the host answers the verdict directly. */
    testKey(body: {
        apiKey?: string;
        accountId?: string;
        baseURL?: string;
    }): Promise<OpenDesignAuthResult>;
    /** Start the browser device-authorization sign-in. */
    startLogin(): Promise<OpenDesignLoginFlowDto>;
    /** One poll of the pending sign-in; the host throttles it to the advertised interval. */
    loginStatus(id: string): Promise<OpenDesignLoginFlowDto>;
    cancelLogin(id: string): Promise<{
        cancelled: boolean;
    }>;
    /** Read each OAuth account's wallet balance once (one upstream call per account). */
    readUsage(): Promise<{
        usage: OpenDesignUsageDto;
        status: OpenDesignWebStatus;
    }>;
    setEnabledModels(enabledModelIds: string[] | null): Promise<OpenDesignWebStatus>;
    setContextWindow(model: string, contextWindow: number | null): Promise<OpenDesignWebStatus>;
    setVisibility(model: string, visible: boolean): Promise<OpenDesignWebStatus>;
    setVisibilityAll(mode: 'all' | 'none' | 'invert'): Promise<OpenDesignWebStatus>;
    refreshCatalog(): Promise<{
        added: string[];
        status: OpenDesignWebStatus;
    }>;
}
//# sourceMappingURL=api.d.ts.map