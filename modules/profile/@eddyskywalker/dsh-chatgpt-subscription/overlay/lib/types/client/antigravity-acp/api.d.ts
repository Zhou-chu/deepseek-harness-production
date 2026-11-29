import type { AntigravityAcpStatusDto, AntigravityAcpSettingsUpdateDto } from '../../shared/antigravity-acp-contracts.ts';
/**
 * The Antigravity (ACP) settings API, as the card uses it.
 *
 * Same envelope and fetch shape as every other provider section, so the shared
 * components read alike.
 */
export declare class AntigravityAcpApi {
    status(): Promise<AntigravityAcpStatusDto>;
    /** Submit one settings patch and receive the refreshed status. */
    update(patch: AntigravityAcpSettingsUpdateDto): Promise<AntigravityAcpStatusDto>;
    /** Force a live catalogue read. */
    refresh(): Promise<AntigravityAcpStatusDto>;
    /** Run the line's self-check and return its one-line-per-stage report. */
    doctor(): Promise<{
        ok: boolean;
        steps: {
            id: string;
            ok: boolean;
            detail: string;
        }[];
    }>;
    /**
     * Start the official sign-in.
     *
     * The browser is opened by `agy` itself; this call only asks the host to
     * spawn it. Nothing here opens a window, which is what keeps one click from
     * producing two Google pages.
     */
    startLogin(): Promise<{
        started: boolean;
    }>;
    /** Re-read the auth state after a sign-in attempt. */
    loginStatus(): Promise<AntigravityAcpStatusDto['auth']>;
}
//# sourceMappingURL=api.d.ts.map