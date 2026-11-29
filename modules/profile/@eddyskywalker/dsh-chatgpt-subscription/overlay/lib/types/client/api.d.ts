import type { DeviceLoginStartDto, LoginEventDto, LoginStartDto, PluginStatusDto, QuotaStatusDto, ConnectionTestDto, SubscriptionPreferencesDto, SubscriptionPreferencesUpdateDto, CompactionCandidatesDto } from '../shared/contracts.ts';
export declare class SubscriptionApi {
    status(): Promise<PluginStatusDto>;
    startLogin(): Promise<LoginStartDto>;
    /**
     * Start a device-code sign-in instead of the browser callback.
     *
     * The answer already carries what the panel shows — the code, the page, the
     * deadline — so the card does not have to ask the status route for it, and the
     * wait for confirmation arrives on the same event stream as any other login.
     */
    startDeviceLogin(): Promise<DeviceLoginStartDto>;
    cancelLogin(loginId: string): Promise<{
        cancelled: boolean;
    }>;
    /** Sign out one pooled account; without an id, the active one. */
    logout(accountId?: string): Promise<{
        authenticated: false;
    }>;
    /**
     * One account-pool action, returning the refreshed status.
     *
     * The host answers with the same envelope the status route uses, so the card
     * never has to guess what the pool looks like after a change.
     */
    accountAction(action: 'set-primary' | 'set-alias' | 'delete' | 'clear-cooldown' | 'strategy' | 'relogin', body?: {
        accountId?: string;
        alias?: string;
        strategy?: string;
    }): Promise<PluginStatusDto>;
    /**
     * Import this machine's Codex CLI sign-in, answering with the refreshed status.
     *
     * The body names the source rather than the URL carrying it, so the host can
     * refuse a sign-in it does not import with a sentence instead of a silent
     * no-op. The type is 'codex' alone on purpose: Claude Code and MiniMax Code are
     * imported from their own provider settings, and a union here would invite a
     * call the host always answers with a 400.
     */
    adoptLocalLogin(source: 'codex'): Promise<PluginStatusDto>;
    /** Forget every imported snapshot. The CLIs' own files are never touched. */
    disableAdoptedLocalLogins(): Promise<PluginStatusDto>;
    /**
     * Choose the account-pool store, answering with the refreshed status.
     *
     * The host persists the choice before resolving again, so the status that comes
     * back already names the store the pools will read and write from here on.
     */
    setPoolStorage(mode: 'keyring' | 'credentials'): Promise<PluginStatusDto>;
    refresh(): Promise<PluginStatusDto>;
    refreshQuota(): Promise<QuotaStatusDto>;
    useResetCredit(): Promise<QuotaStatusDto>;
    testConnection(): Promise<ConnectionTestDto>;
    updatePreferences(patch: SubscriptionPreferencesUpdateDto): Promise<SubscriptionPreferencesDto>;
    /** Every route a compaction summary may be pointed at, read per call. */
    compactionCandidates(): Promise<CompactionCandidatesDto>;
    events(loginId: string): EventSource;
}
export declare function parseLoginEvent(event: MessageEvent<string>): LoginEventDto | null;
//# sourceMappingURL=api.d.ts.map