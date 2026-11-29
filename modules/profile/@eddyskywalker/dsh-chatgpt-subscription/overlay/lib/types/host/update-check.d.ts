import type { Context } from '@deepseek-ai/cordis';
import { UPDATE_CHECK_PATH, UPDATE_APPLY_PATH } from '../shared/update-contracts.ts';
import type { UpdateInstallKind } from '../shared/update-contracts.ts';
export { UPDATE_CHECK_PATH, UPDATE_APPLY_PATH };
/** The manifest this process is running from. */
export interface OwnManifest {
    /** The `version` field, or null when the manifest carries none. */
    version: string | null;
    /** Directory holding that `package.json`: the plugin root, before symlinks are resolved. */
    root: string;
}
/**
 * The `pluginManager` service as these routes use it.
 *
 * Structural rather than imported: the service ships with the Host, and this
 * plugin supports a peer range that predates it, so a build must compile (and
 * run) on a Host that never provides it.
 */
export interface UpdatePluginManager {
    /** Installed bundles with the spec pnpm would accept; absent on older managers. */
    listBundles?(): Promise<readonly UpdateBundleRow[]>;
    /** Install one spec, as `dsh plugin add` would. */
    installBundle(spec: string, options?: {
        enabled?: boolean;
        requestId?: string;
    }): Promise<UpdateChangeResult>;
    /**
     * Remove one installed bundle, as `dsh plugin remove` would.
     *
     * Optional because older Hosts do not expose it: the update then has only the
     * direct-install path, exactly as before this field existed.
     */
    removeBundle?(name: string): Promise<UpdateChangeResult>;
}
/** The fields of one bundle row these routes read. */
export interface UpdateBundleRow {
    name: string;
    /** The installable spec; carries `link:`/`file:` for a local dependency. */
    source?: string;
    version?: string;
}
/** The fields of one install result these routes read. */
export interface UpdateChangeResult {
    application?: 'applied' | 'restart-required' | 'overridden' | 'failed' | 'cancelled';
    version?: string;
    /** Whether the profile files actually changed; a removal that reports false removed nothing. */
    changed?: boolean;
    error?: {
        code?: string;
        diagnostic?: string;
    };
    packageResult?: {
        output?: string;
    };
}
export interface UpdateRouteOptions {
    /**
     * The fetch the registry question goes through.
     *
     * The Host's proxy-aware fetch, for the same reason every other line takes
     * one: this deployment reaches the network through a local proxy, and a bare
     * `fetch` would fail on a machine where every other request succeeds.
     */
    fetchFn?: typeof fetch;
    /** Test seam: where the running copy's manifest is read from. */
    readManifest?: () => Promise<OwnManifest | null>;
    /** Test seam: the plugin manager this Host exposes; defaults to `ctx.get('pluginManager')`. */
    manager?: () => UpdatePluginManager | null;
}
/**
 * Read this process's own manifest, climbing at most {@link MANIFEST_WALK_DEPTH} directories.
 *
 * The start point is this module's own URL, never a fixed relative path: a
 * bundled copy lives at `<root>/lib/index.js` and a source copy at
 * `<root>/src/host/update-check.ts`, so `../package.json` names two different
 * files depending on how the plugin was loaded. A `package.json` is accepted
 * only when its `name` is this package, which also stops the walk at a
 * workspace root that shares the directory tree.
 *
 * @param fromFile - The module URL to start from; defaults to this module's.
 * @returns the manifest, or null when no ancestor directory holds one.
 */
export declare function readOwnManifest(fromFile?: string): Promise<OwnManifest | null>;
/**
 * Whether an installed copy is a local development link.
 *
 * A package installed from the registry resolves through a `node_modules`
 * directory; a `link:`/`file:` dependency resolves to wherever its author keeps
 * the sources, which is not under one. Matching whole path segments rather than
 * a substring keeps a directory named `node_modules-backup` from passing for
 * the real thing.
 *
 * @param root - The plugin root, after symlinks are resolved.
 * @returns the kind the path implies.
 */
export declare function installKindFromPath(root: string): UpdateInstallKind;
/**
 * Compare two semver strings, prerelease versions included.
 *
 * Only what this feature needs is implemented — the numeric triple, and the rule
 * that a prerelease sorts below the same numbers' release. Build metadata is
 * ignored, as semver requires. A dot-separated prerelease tail is compared
 * identifier by identifier: numeric identifiers numerically, alphanumeric ones
 * by ASCII order, and a numeric identifier sorts below an alphanumeric one.
 *
 * @returns a negative number when `left` is older, 0 when equal, a positive
 * number when newer, and null when either side is not a version this can order.
 */
export declare function compareVersions(left: string, right: string): number | null;
/**
 * Register the update check and the one-tap update.
 *
 * @param ctx - Host context whose `webServer` takes the two exact routes.
 * @param options - The proxy-aware fetch and the two test seams.
 * @returns a disposer for both routes.
 */
export declare function registerUpdateRoutes(ctx: Context, options?: UpdateRouteOptions): () => void;
//# sourceMappingURL=update-check.d.ts.map