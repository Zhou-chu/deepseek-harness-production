/**
 * Gateway listing: the installed-plugin inventory read from the profile's
 * package.json, its node_modules manifests, and the patch rows' enablement.
 * The npm web runtime has no installer inventory service, so this module is
 * the read side of the gateway (the write side is the official CLI).
 * @module @linxin666/dsh-client-ui-plugin-manager/host
 */
import type { InstalledPluginItem } from '../core/protocol.ts';
import type { LayerSnapshot } from '../core/patch-diff.ts';
import { type ProfileFacts } from './profile.ts';
/**
 * Entry rows that must never carry a disabled override: the manager tab
 * itself (the UI performing the write) and the family settings surface the
 * tab injects into. Covers both the standalone and the aggregate row ids. The
 * standalone id is this package's own `cordis.patch.yml` insert id, never the
 * official `ui-plugin-manager` row the DSH web-app bundle already claims.
 *
 * `web-ui-compat` is deliberately NOT locked (issue #1901). It used to be:
 * the compat row carried the inlined browser half of every family, so
 * disabling it blanked the whole page while the host rows kept running. Family
 * rows mount their own packages now, and the compat row is the optional
 * compatibility patch layer the issue asks users to be able to turn off.
 */
export declare const LOCKED_ENTRY_IDS: ReadonlySet<string>;
/** The listing result: plugin rows plus the raw layer snapshot for diffs. */
export interface GatewaySnapshot {
    plugins: InstalledPluginItem[];
    layer: LayerSnapshot;
}
/** Whether an install spec names a git/file/link source rather than a registry package. */
export declare function sourceKindOf(spec: string): 'npm' | 'git';
/**
 * The entry ids one installed dependency claims: the insert ids of its own
 * bundle patch, falling back to the package name. Shared by the listing read
 * side and the set-enabled write side so both agree on the id space — writing
 * package-name rows while reading bundle-patch ids made the switches inert.
 * @param facts - resolved profile locations.
 * @param name - dependency name (possibly scoped).
 * @returns the claimed entry ids, never empty.
 */
export declare function claimedEntryIdsOf(facts: ProfileFacts, name: string): Promise<string[]>;
/**
 * The insert rows one installed dependency claims, id plus the entry's own
 * name (falling back to the package name for plain plugins). The set-enabled
 * write side needs the entry's own name: the include patch semantics skip a
 * bare override row whose name mismatches the inserted entry's name.
 * @param facts - resolved profile locations.
 * `baseEnabled` carries the bundle layer's own enablement for the row: a
 * package that ships a row disabled cannot be switched on by deleting the user
 * override, so the caller needs it to write an explicit `disabled: false`.
 * @param facts - resolved profile locations.
 * @param name - dependency name (possibly scoped).
 * @returns the claimed rows, never empty.
 */
export declare function claimedEntryRowsOf(facts: ProfileFacts, name: string): Promise<Array<{
    id: string;
    name: string;
    baseEnabled: boolean;
}>>;
/**
 * Build one installed-plugin row from the profile facts: version from the
 * installed manifest, enablement from the entry ids its own bundle patch
 * claims (plain plugins use the package name as the row id).
 * @param facts - resolved profile locations.
 * @param name - dependency name (possibly scoped).
 * @param spec - the install spec recorded in the profile dependencies.
 * @param rowEnabled - row enablement by id.
 * @returns the wire-shaped plugin row.
 */
export declare function buildPluginRow(facts: ProfileFacts, name: string, spec: string, rowEnabled: ReadonlyMap<string, boolean>): Promise<InstalledPluginItem>;
/**
 * Find the dependency whose bundle patch claims one entry id (row-level
 * set-enabled target). Reads every dependency's bundle patch; profiles carry
 * a handful of dependencies, so the scan is cheap and needs no index.
 * @param facts - resolved profile locations.
 * @param dependencies - profile dependency names.
 * @param entryId - the claimed entry id to locate.
 * @returns the owning dependency name and the claimed row, or undefined.
 */
export declare function findRowOwner(facts: ProfileFacts, dependencies: readonly string[], entryId: string): Promise<{
    packageName: string;
    row: {
        id: string;
        name: string;
        baseEnabled: boolean;
    };
} | undefined>;
/**
 * Build the gateway listing and the layer snapshot.
 * @param facts - resolved profile locations.
 * @param patchText - current profile patch text.
 * @returns plugin rows (wire shape of the official list) and the layer state.
 */
export declare function snapshotGateway(facts: ProfileFacts, patchText: string): Promise<GatewaySnapshot>;
