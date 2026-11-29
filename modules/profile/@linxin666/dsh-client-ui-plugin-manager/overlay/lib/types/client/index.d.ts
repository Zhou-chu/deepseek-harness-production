/**
 * Plugin-manager browser half: contributes this package's surfaces on the
 * official Plugins page — the check-for-updates block, the list-level update
 * toolbar, and the built-in plugin group at the list's bottom — and provides the
 * dual-channel face as the `'pluginManager'` cordis service for sibling client
 * plugins.
 *
 * It is dual-channel: on runtimes with the official installer services
 * (DSHCode, the 1.0.4 checkout web) every operation rides the official
 * `/plugin-installer` and `/plugin-control` loopback RPC channels (the single
 * writer); on the npm-published web runtime those channels do not exist, so the
 * same face falls back to this package's own loopback HTTP gateway, which
 * spawns the official CLI for writes. Neither the patch nor service consumers
 * know which mode the face runs in.
 *
 * The package used to register its own "Plugin manager" tab into the official
 * Plugins settings section (`settings.plugins.tab`). Installing, uninstalling
 * and enabling moved to the official page long ago, and the tab's remaining
 * half was UI no official page renders; the tab is gone and its one genuinely
 * missing capability — comparing an installed plugin against its registry
 * source, with the DSH-runtime compatibility gate — now renders inside the
 * official page through the `plugins.detail.section` seat it declares.
 * @module @linxin666/dsh-client-ui-plugin-manager/client
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type PluginUpdatePatchInjected } from './PluginUpdatePatch.tsx';
import { type PluginManagerKey } from './locales.ts';
import { type PluginBatchUpdateResult, type RestartMode, type RestartPlanWire } from '../core/protocol.ts';
import { type PluginManagerService } from '../core/service.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** Copy for the check-for-updates patch. */
        'settings.pluginManager': PluginManagerKey;
    }
}
/** Services required by the patch registration and both channels. */
export declare const inject: string[];
/**
 * The face the update patch and the `'pluginManager'` cordis service share:
 * the patch's wire surface plus the cross-plugin service contract. The gateway
 * host still records install conflicts and boot failures; no client surface
 * consumes either since the tab left, so neither is on this face.
 */
export type PluginManagerFace = PluginUpdatePatchInjected & PluginManagerService & {
    /**
     * Restart DSH so an applied plugin update is loaded. Always rides this
     * package's own loopback route: neither official channel
     * (`/plugin-installer`, `/plugin-control`) has a restart method, and the
     * route answers how the restart was carried out (in-place relaunch, or a
     * packaged Desktop shell that owns the process tree). See host/restart.ts.
     */
    restart: () => Promise<RestartMode>;
    /**
     * Read how a restart would be carried out without triggering it (the same
     * route's plan read). The toolbar words its confirmation from this, so a
     * packaged Desktop host can say what its system dialog will do, and a
     * systemd host can name the unit that restarts, instead of surprising the
     * user with either.
     */
    restartPlan: () => Promise<RestartPlanWire>;
    /**
     * Apply every listed update in one run, answering the rows that landed and the
     * rows that did not.
     *
     * The list-level toolbar used to drive one update job per plugin from the
     * browser, which spent a request and a job on each row and left the sequence —
     * and the decision to stop at the first refusal — in the component. The gateway
     * half now runs that sequence on the host as one job; the official installer
     * channel has no batch endpoint, so there the batch stays a loop of its own
     * single update, which is the only writer that channel accepts.
     */
    updateAll: (ids: readonly string[]) => Promise<PluginBatchUpdateResult>;
};
/**
 * Build the dual-channel face once: official-channel and gateway-channel
 * implementations, the mode detection that picks between them, and the
 * change-notification listener set. The returned face is both the update
 * patch's injected props and the value provided as the
 * `'pluginManager'` cordis service.
 * @param ctx - the client context (connection).
 * @returns the shared face.
 */
export declare function createPluginManagerFace(ctx: ClientContext): PluginManagerFace;
/** Contribute the check-for-updates patch and provide the shared face. */
export declare function apply(ctx: ClientContext): void;
