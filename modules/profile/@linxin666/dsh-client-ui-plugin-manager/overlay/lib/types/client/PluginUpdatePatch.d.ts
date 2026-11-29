import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { InstallProgressItem, PluginUpdateItem, PluginUpdateResult } from '../core/protocol.ts';
/** One loader row of a bundle, as the official page's subject carries it. */
export interface PluginPageRowRef {
    rowId: string;
    moduleName: string;
    enabled: boolean;
}
/** One bundle, as the official page's subject carries it. */
export interface PluginPageBundleRef {
    name: string;
    version?: string;
    installed: boolean;
    enabled: boolean;
    rows: readonly PluginPageRowRef[];
}
/**
 * The subject the official Plugins page renders a contributed section with:
 * its bundle page, its row page, or an official plugin's page. This package
 * only speaks to the bundle case.
 */
export type PluginPageSubject = {
    kind: 'bundle';
    pkg: PluginPageBundleRef;
} | {
    kind: 'row';
    pkg: PluginPageBundleRef;
    row: PluginPageRowRef;
} | {
    kind: 'item';
    id: string;
};
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface SlotMap {
        /**
         * One section contributed under a Plugins page's own content. Declared at
         * runtime by the official plugin-manager page's `main` registration; the
         * type is re-declared here, identically, so this package can register into
         * it without importing the page (the same way family plugins re-declare
         * `plugins.bundle.config`).
         */
        'plugins.detail.section': {
            kind: 'list';
            scope: 'root';
            owner: {
                subject: PluginPageSubject;
            };
        };
    }
}
/** Registration-side wire face the patch consumes. */
export interface PluginUpdatePatchInjected {
    /** Whether this browser has loopback authority to use the host routes. */
    isLoopback: boolean;
    /** Compare every installed plugin against the version its source serves. */
    checkUpdates: () => Promise<PluginUpdateItem[]>;
    /**
     * Re-install one plugin from its recorded source. Resolves with what landed:
     * the row at the new version, plus the bundles only a restart loads. A landed
     * update that needs a restart is not a failure and must not be reported as one.
     */
    update: (id: string) => Promise<PluginUpdateResult>;
    /** Read the current install/update progress. */
    status: () => Promise<InstallProgressItem>;
}
/** Full component props assembled by the Plugins page's section renderer. */
export type PluginUpdatePatchProps = PropsRuntime<'plugins.detail.section'> & PropsLocale<'settings.pluginManager'> & InjectFace<PluginUpdatePatchInjected>;
/**
 * What the host's compatibility verdict amounts to for one update row.
 *
 * `compatible === false` on its own does not mean "this DSH is too old": the
 * host leaves `hostVersion` off a blocked row whenever it could not read its
 * own runtime version (issue #1819) and whenever it could not evaluate the
 * declared range at all — an empty declaration, a range node-semver rejects, a
 * host string that is not one version (issue #1899). Only a row that carries a
 * host version was actually compared against that version, so only that row
 * may send the user to upgrade DSH.
 *
 * The verdict is derived here once and shared by both surfaces that render it
 * (this section and the list-level toolbar) so the two cannot drift apart:
 * that drift is what left the "cannot verify" case telling users to upgrade a
 * DSH the host never checked.
 */
export type DshGate = 'open' | 'below-minimum' | 'unverified';
/**
 * Read the gate state out of one wire row.
 * @param item - the update row, or undefined when no check has answered yet.
 * @returns `open` when nothing blocks the update, otherwise the reason it is
 * held back: `below-minimum` only when the host compared a version it read,
 * `unverified` when it could not make that comparison.
 */
export declare function dshGateOf(item: Pick<PluginUpdateItem, 'compatible' | 'hostVersion'> | undefined): DshGate;
/**
 * The update block on one official Plugins page: one check action, the verdict
 * for this page's bundle, and the update action it unlocks. The check is
 * explicit rather than automatic because one check reads every installed
 * plugin's registry manifest; a page visit must not fan that out.
 */
export declare function PluginUpdatePatch(props: PluginUpdatePatchProps): import("react").JSX.Element | null;
