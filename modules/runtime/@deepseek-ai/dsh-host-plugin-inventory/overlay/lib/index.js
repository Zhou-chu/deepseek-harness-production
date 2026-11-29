import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { createPluginMetaCache } from "./plugin-meta-cache.mjs";
/** Runtime mirror: FiberState is a cross-package const enum. */
const FIBER_STATE = {
	PENDING: 0,
	LOADING: 1,
	ACTIVE: 2,
	FAILED: 3,
	DISPOSED: 4,
	UNLOADING: 5
};
/** Shared display-metadata cache for entries and preset rows naming the same package. */
const pluginMeta = createPluginMetaCache();
/** Complete public projection of Cordis Fiber states. */
const FIBER_PHASE = {
	[FIBER_STATE.PENDING]: "pending",
	[FIBER_STATE.LOADING]: "loading",
	[FIBER_STATE.ACTIVE]: "active",
	[FIBER_STATE.FAILED]: "failed",
	[FIBER_STATE.DISPOSED]: null,
	[FIBER_STATE.UNLOADING]: "unloading"
};
/**
* Brand an existing Loader-tree entry id at the owning boundary.
* @param value - the entry id as the Loader tree spells it.
* @returns the same id as the inventory's branded entry id.
*/
function pluginEntryId(value) {
	return value;
}
/** Remote-only service exposing the Loader's current non-group entry state. */
class PluginInventoryGateway extends TypertRemoteService {
	static inject = ["loader"];
	constructor(ctx) {
		super(ctx, "pluginInventory");
	}
	/**
	* Read the Loader directly on every call. Cordis's internal plugin/status
	* events already maintain Entry.fiber and Fiber.state, so a second cache
	* would only add another lifecycle truth to keep synchronized.
	*
	* When an agent-preset roster is composed, the snapshot also carries each
	* preset's composition rows, because those rows — not the Loader's own
	* entries — are where a deployment that mounts the roster runs its
	* model-facing plugins.
	* @returns Current non-group Loader entries in Loader order, with optional display metadata
	* and per-preset compositions when a roster is composed.
	*/
	async list() {
		return readPluginInventory(this.ctx);
	}
}
// Equivalent to the generated @Remote("list") marker, without the duplicated decorator boilerplate.
Object.defineProperty(PluginInventoryGateway.prototype, "@deepseek-ai/dsh-typert-protocol/remote-methods", {
	configurable: true,
	value: Object.freeze({
		version: 1,
		methods: Object.freeze([Object.freeze({
			method: "list",
			invocation: Object.freeze({ kind: "direct" })
		})])
	})
});
/** Read current Loader entries and optional preset compositions.
* @param ctx Context with the Loader service.
* @returns Current inventory with optional display metadata and no separate runtime cache.
*/
async function readPluginInventory(ctx) {
	const entries = [];
	const packages = ctx.get("pluginPackages");
	for (const entry of ctx.loader.entries()) {
		if (entry.options.group) continue;
		const base = entry.parent.tree.ctx.baseUrl;
		const meta = base === void 0 ? void 0 : pluginMeta(packages, entry.options.name, base);
		const fiber = entry.fiber;
		const fiberPhase = fiber === void 0 ? null : FIBER_PHASE[fiber.state];
		let diagnostic;
		if (fiber !== void 0 && fiberPhase === "failed") try {
			await fiber.await();
		} catch (error) {
			diagnostic = error instanceof Error ? error.message : String(error);
		}
		entries.push({
			entryId: pluginEntryId(entry.id),
			moduleName: entry.options.name,
			enabled: !entry.disabled,
			fiberPhase,
			...diagnostic === void 0 ? {} : { diagnostic },
			...meta === void 0 ? {} : { meta }
		});
	}
	const presets = ctx.get("agentPresets");
	const management = ctx.get("pluginManager") === void 0 ? {} : { managementAvailable: true };
	if (presets === void 0) return {
		entries,
		...management
	};
	return {
		entries,
		agentPresets: (await presets.compositionInventory()).map((composition) => ({
			...composition,
			rows: composition.rows.map(({ fiberState, ...row }) => {
				const meta = ctx.baseUrl === void 0 ? void 0 : pluginMeta(packages, row.moduleName, ctx.baseUrl);
				return {
					...row,
					fiberPhase: fiberState === void 0 ? null : FIBER_PHASE[fiberState],
					...meta === void 0 ? {} : { meta }
				};
			})
		})),
		...management
	};
}
export { PluginInventoryGateway, PluginInventoryGateway as default, pluginEntryId, readPluginInventory };
