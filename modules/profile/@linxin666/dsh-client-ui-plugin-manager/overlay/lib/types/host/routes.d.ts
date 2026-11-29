/**
 * The gateway HTTP surface: loopback-fenced routes serving the plugin
 * inventory, CLI-backed install/removal jobs, next-start enablement, the
 * (empty on this runtime) failure ring, and registry update checks. The
 * fence is the shared family loopback guard — same-origin local browsers
 * only, mirroring the official loopback authority the installer channels
 * would have enforced.
 * @module @linxin666/dsh-client-ui-plugin-manager/host
 */
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver';
import { type CliGateway } from './gateway.ts';
import { type ProfileFacts } from './profile.ts';
import { buildPluginRow } from './state.ts';
import { type RestartFacts, type RestartRuntime } from './restart.ts';
/** Route prefix the browser half mirrors. */
export declare const GATEWAY_PREFIX = "/api/plugin-manager";
/** Dependencies every route shares. */
export interface GatewayRouteDeps {
    facts: ProfileFacts;
    gateway: CliGateway;
    /**
     * Resolve the dsh binary presence. Only the CLI-backed writer needs it: an
     * application-owned profile writes through the official in-process manager
     * (`gateway.usesNativeWriter()`), so its routes must not demand a binary.
     */
    cliAvailable: () => boolean;
    /** Registry fetch seam for update checks (test seam); the default reads the
     * `/<name>/latest` manifest including the `dsh` / `engines` metadata. */
    fetchManifest?: (name: string) => Promise<RegistryVersionManifest | undefined>;
    /**
     * Running DSH host version seam (test seam). The default reads the version of
     * the running installation in process, then falls back to `dsh --version`.
     */
    dshVersion?: () => Promise<string | undefined>;
    /**
     * The running installation's own `@deepseek-ai/dsh` package.json, when the
     * launcher published one. It is the primary version source: the file belongs
     * to the runtime this process booted, so reading it needs no subprocess and no
     * PATH — which a packaged Desktop host does not have (issue #1819).
     */
    installAnchor?: string;
    /** Official-channel detection seam (test seam); defaults to the boot dump probe. */
    officialChannels?: () => Promise<boolean>;
    /** Launch-fact seam for the restart route (test seam); defaults to this process. */
    restartFacts?: () => RestartFacts;
    /** Restart effect seam (test seam); defaults to the detached helper plus a real exit. */
    restartRuntime?: RestartRuntime;
}
/** The published `/latest` manifest: version plus the compat metadata fields. */
export interface RegistryVersionManifest {
    version: string;
    /** Untrusted package manifest `dsh` object (bundle / client / engines). */
    dsh?: unknown;
    /** Untrusted package manifest `engines` object (node / dsh). */
    engines?: unknown;
}
/**
 * Build the gateway routes.
 * @param deps - profile facts, the CLI gateway, and seams.
 * @returns the web-server routes to register.
 */
export declare function makeGatewayRoutes(deps: GatewayRouteDeps): WebRoute[];
/** Re-exported for host wiring: build a plugin row against the live snapshot. */
export { buildPluginRow };
