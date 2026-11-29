/**
 * Host routes for the Antigravity (ACP) line: `/antigravity-acp/api/*`.
 *
 * The card needs exactly four things and no more: what executable is running,
 * whether the account is signed in, which models exist, and what the user chose.
 * Everything else - quota percentages, account lists, token expiry - is
 * deliberately absent, because the official ACP server publishes none of it and
 * a card that invents a number is worse than a card with one fewer row.
 *
 * Every state-changing path is a same-origin JSON POST. Reads are GET. No
 * response ever carries a credential: the plugin does not hold one to leak.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/routes
 */
import type { Context } from '@deepseek-ai/cordis';
import type { AntigravityAcpModelDto, AntigravityAcpSettingsUpdateDto, AntigravityAcpStatusDto } from '../../shared/antigravity-acp-contracts.ts';
import type { AcpCatalog } from './catalog.ts';
import type { AntigravityAcpSettings, AntigravityAcpSettingsStore } from './settings.ts';
import type { ResolvedAcpBinary } from './binary.ts';
import type { AntigravityAcpUsageDto } from '../../shared/antigravity-acp-contracts.ts';
/** What the routes read from the rest of the line. */
export interface AntigravityAcpRouteOptions {
    settings: AntigravityAcpSettingsStore;
    catalog: AcpCatalog;
    /**
     * Resolve the executable on demand, so the card always shows the current one.
     *
     * `fresh` means the user asked (a refresh click, a settings change): only then may
     * the resolver download a release. A passive render must never start an install,
     * which is why this is a request and not a getter.
     */
    resolveBinary(options?: {
        fresh?: boolean;
    }): Promise<{
        binary?: ResolvedAcpBinary;
        error?: string;
        deferred?: boolean;
    }>;
    /** Forget the cached resolution, e.g. after `binaryPath` changed. */
    invalidateBinary?(): void;
    /** Start the official sign-in. */
    login(): Promise<{
        started: boolean;
        error?: string;
    }>;
    /** Read the auth state; `force` bypasses any cache the line keeps around it. */
    auth(options?: {
        force?: boolean;
    }): Promise<AntigravityAcpStatusDto['auth']>;
    /** Last completed turn's token counts. */
    usage(): AntigravityAcpUsageDto | undefined;
    /** Context occupancy of the live turn, when the server reported one. */
    occupancy?(): {
        used: number;
        size: number;
        at: number;
    } | undefined;
    /** Current route conflict, when another adapter owns the id. */
    conflict(): string | null;
    /** Run the line's self-check; absent in builds that do not wire it. */
    runDoctor?(): Promise<{
        ok: boolean;
        steps: {
            id: string;
            ok: boolean;
            detail: string;
        }[];
    }>;
}
/**
 * Build the status payload the card renders.
 *
 * @param options - The line's live state and actions.
 * @param read - `fresh` when this read is a user action rather than a poll.
 * @returns The status the card renders.
 */
export declare function readStatus(options: AntigravityAcpRouteOptions, read?: {
    fresh?: boolean;
}): Promise<AntigravityAcpStatusDto>;
/**
 * Mount every route of this line.
 *
 * @param ctx - Plugin context owning the web server.
 * @param options - The line's live state and actions.
 * @returns Disposer for the routes.
 */
export declare function registerAntigravityAcpRoutes(ctx: Context, options: AntigravityAcpRouteOptions): () => void;
/** Models the user chose to expose; `null` means every model. */
export declare function visibleModels(models: readonly AntigravityAcpModelDto[], settings: AntigravityAcpSettings): AntigravityAcpModelDto[];
/**
 * Read one settings body.
 *
 * A field of the wrong type refuses the whole body: half-applying a patch is how
 * a card ends up showing a state the user never chose.
 *
 * @param body - Parsed JSON object.
 * @returns The patch, or undefined when any field is unacceptable.
 */
export declare function readSettingsUpdate(body: Record<string, unknown>): AntigravityAcpSettingsUpdateDto | undefined;
//# sourceMappingURL=routes.d.ts.map