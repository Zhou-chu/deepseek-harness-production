/**
 * The list-level toolbar: check every installed third-party plugin for a newer
 * registry release, apply them in one run, then restart DSH to load them.
 *
 * It exists because the official Plugins page compares one package at a time
 * (its `plugins.detail.section` contributions render on a bundle's page), while
 * the answer a user wants when they open the page is "is anything of mine out
 * of date, and can I just fix it". It is mounted beside the page's "Installed"
 * heading (see plugin-toolbar-mount.tsx) because that heading is the page's own
 * chrome and the page declares no seat next to it.
 *
 * Policy lives in core/updates.ts (third-party only, compatibility-gated) and
 * the operations come from the injected face, so this component is pure
 * rendering plus the sequence of calls: nothing here touches the DOM beyond its
 * own subtree.
 * @module @linxin666/dsh-client-ui-plugin-manager/client
 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { PluginBatchUpdateResult, PluginUpdateItem, RestartMode, RestartPlanWire } from '../core/protocol.ts';
/** The operations the toolbar drives (the package's dual-channel face). */
export interface PluginListToolbarInjected {
    /** Whether this browser has loopback authority to use the host routes. */
    isLoopback: boolean;
    /** Compare every installed plugin against the version its source serves. */
    checkUpdates: () => Promise<PluginUpdateItem[]>;
    /**
     * Apply every listed update in one run and answer which rows landed and which
     * did not.
     *
     * One call rather than one call per plugin: the sequence (and the decision that
     * a refused row does not end the run) is the host's, so the toolbar no longer
     * spends a request and a job on each row. A row that landed but needs a restart
     * is still an applied row — it joins the restart list instead of failing.
     */
    updateAll: (ids: string[], onRow?: (row: UpdateCursor) => void) => Promise<PluginBatchUpdateResult>;
    /**
     * Read how a restart would be carried out, without carrying it out: the
     * confirmation must name the same consequence the host will produce (an
     * in-place relaunch, the packaged Desktop shell's own recovery dialog, a
     * systemd unit restart, or a manual restart), and a plan read has no side
     * effects. A systemd plan carries the unit it would restart.
     */
    restartPlan: () => Promise<RestartPlanWire>;
    /** Restart the host so an applied update is loaded. */
    restart: () => Promise<RestartMode>;
}
/** Full component props. */
export type PluginListToolbarProps = PropsLocale<'settings.pluginManager'> & PluginListToolbarInjected;
/** Which row a running batch is on, as the face reports it. */
export interface UpdateCursor {
    /** Package name of the row in flight. */
    id: string;
    /** One-based position of that row in the run. */
    index: number;
    /** How many rows the run was asked to apply. */
    total: number;
}
/**
 * The toolbar itself. All state is local: the page around it owns the plugin
 * list, and a restart tears this component down anyway.
 */
export declare function PluginListToolbar(props: PluginListToolbarProps): import("react").JSX.Element;
