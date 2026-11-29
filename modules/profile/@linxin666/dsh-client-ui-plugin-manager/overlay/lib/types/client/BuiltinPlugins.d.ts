/**
 * The "Built-in plugins" group at the bottom of the official Plugins page.
 *
 * By default it lists every global Loader entry no installed bundle contributes —
 * the rows a profile patch inserts itself (the Computer Use pair among them) and
 * the rows the host ships globally — each with the official manager's own switch,
 * so a row is enabled or disabled by exactly the call the official page makes.
 * One control widens that list to every Loader entry and names, on each row a
 * bundle adds, the bundle that adds it: those rows are the ones a reader also
 * meets on that bundle's own page, and the answer to "why is this here twice" is
 * that sentence. Below it, the agent preset compositions the same inventory
 * reports are rendered read-only: a preset's rows are composed per session and
 * only a Loader context can decide a `!!js` condition, so nothing here offers
 * them a switch.
 *
 * Every state shown is the Loader's own: after an accepted write the group
 * re-reads instead of trusting the answer, a refusal is named by the code the
 * manager returned, and a locked row says which lock it is.
 * @module @linxin666/dsh-client-ui-plugin-manager/client
 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type DisplayText } from '../core/builtin.ts';
import type { RemoteSnapshot } from './native-faces.ts';
/** The operations the group drives, all of them the official manager's own. */
export interface BuiltinPluginsInjected {
    /** The official faces, sampled on every render; its `version` moves on change. */
    remote: RemoteSnapshot;
    /**
     * Resolve package metadata text through the language the GUI is showing. The
     * inventory hands back translations, not strings, and the mount owns no
     * language of its own.
     */
    resolveText: (text: DisplayText) => string;
}
/** Full component props. */
export type BuiltinPluginsProps = PropsLocale<'settings.pluginManager'> & BuiltinPluginsInjected;
/**
 * The group itself. All state is local: the page around it owns the plugin list,
 * and the Loader is the only truth this component reports.
 */
export declare function BuiltinPlugins(props: BuiltinPluginsProps): import("react").JSX.Element;
