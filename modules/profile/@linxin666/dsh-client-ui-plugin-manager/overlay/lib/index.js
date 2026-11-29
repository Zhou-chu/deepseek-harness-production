import { spawn } from "node:child_process";
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, realpathSync } from "node:fs";
import { copyFile, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, normalize, posix, sep, win32 } from "node:path";
import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import { homedir } from "node:os";
import { isAbsolute as isAbsolute$1, join as join$1 } from "node:path/posix";
import semver from "semver";
import { AsyncResource } from "node:async_hooks";
//#region src/mount-once.ts
/**
* Host single-instance guard shared by the plugin family. The family bundle
* (dsh-web-all / dsh-skins) namespaces every child row id (web-ui-*), so
* the loader accepts a standalone install of the same package side by side;
* without this guard the second instance would still re-register the same
* webserver routes, tools, settings namespaces, and system-prompt sections
* and fail the boot. mountOnce makes a mount of an already-mounted package a
* no-op for as long as the first instance lives (the browser half is already
* deduped by package name in the client module host).
*
* A no-op is only safe while the holder is ALIVE. The holder can be disposed
* long after the refused mount ran its course: the Host reloads a profile by
* creating the new loader entries before the old ones are torn down (a
* plugin-manager enable/disable/install write, a settings-driven row reload,
* HMR), so the new aggregate shell entry mounts its family plugin while the
* previous entry still owns the name. Dropping that refused mount lost the
* plugin for good - the previous entry then disposed its own mount, releasing
* the name with nobody left to take it, and the family row stayed listed as
* active while its host routes 404ed (the task-board panel showed
* "board.hostError.notMounted", no degraded record appeared, and only a Host
* restart recovered it).
*
* The refused mount is therefore QUEUED, not dropped, and replayed the moment
* the holder releases the name - if the waiting fiber is still alive then. The
* single-instance guarantee is unchanged: exactly one mount is live per
* package name, and the replay re-enters the guard so a later mount still
* dedupes against it.
*
* The registry rides a global symbol so two module instances of the same
* package (npm copy vs repository link) still share one verdict. That symbol
* is a CROSS-REPOSITORY contract, not this file's private state: the four
* satellite packages (dsh-skins / dsh-pet / dsh-presets /
* dsh-community-plugins) are separate repositories carrying their own copy of
* this guard, rebuilt on their own schedule, so the value under `MOUNTED`
* must keep the shape every published copy reads (a `Set` of package names
* with `has`/`add`/`delete`). The wait queues this guard added therefore live
* under their own additive key, and the registry reads back a `Set` even when
* some other build left a different value there. Changing `MOUNTED`'s shape
* in place broke that contract once: a satellite's legacy copy created a
* `Set`, the family's new copy read it as a `Map`, and every family row
* mounted after it failed with "claims.get is not a function".
*
* cordis `ctx.effect` runs its callback immediately and treats the callback's
* return value as the fiber disposer, so the unmarker is returned, not run.
*/
/** Published cross-repository contract: package names currently mounted. */
const MOUNTED = Symbol.for("dsh-web.mounted-plugins");
/** Additive key this guard owns: refused mounts waiting for the name. */
const WAITERS = Symbol.for("dsh-web.mounted-plugins.waiters");
/**
* The shared name registry, always a `Set` whatever another build stored here:
* a foreign value (an interim shape, a hand-written global) must not take every
* family plugin down with it.
* @returns the process-wide set of mounted package names.
*/
function mountedSet() {
	const registry = globalThis;
	const existing = registry[MOUNTED];
	if (existing instanceof Set) return existing;
	const created = /* @__PURE__ */ new Set();
	registry[MOUNTED] = created;
	return created;
}
/** Queue per package name for mounts refused while a holder was alive. */
function mountWaiters() {
	const registry = globalThis;
	return registry[WAITERS] ??= /* @__PURE__ */ new Map();
}
/**
* Wrap a cordis plugin apply so the package runs at most once per process.
* The first mount registers normally and releases the name when its fiber
* disposes; a mount refused while that name is held waits for the release and
* then runs, unless its own fiber disposes first.
* @param packageName - npm package identity shared by every install source.
* @param fn - the original plugin apply.
* @returns an apply of the same shape.
*/
function mountOnce(packageName, fn) {
	const mount = (...args) => {
		const mounted = mountedSet();
		const ctx = args[0];
		if (mounted.has(packageName)) {
			const waiters = mountWaiters();
			const queue = waiters.get(packageName) ?? [];
			let alive = true;
			const pending = { run: () => {
				if (alive) mount(...args);
			} };
			ctx?.effect?.(() => () => {
				alive = false;
				const index = queue.indexOf(pending);
				if (index >= 0) queue.splice(index, 1);
			});
			queue.push(pending);
			waiters.set(packageName, queue);
			return;
		}
		mounted.add(packageName);
		ctx?.effect?.(() => () => {
			mounted.delete(packageName);
			const waiters = mountWaiters();
			const queue = waiters.get(packageName);
			if (queue === void 0) return;
			waiters.delete(packageName);
			for (const waiter of queue.splice(0)) queueMicrotask(() => {
				waiter.run();
			});
		});
		return fn(...args);
	};
	return mount;
}
//#endregion
//#region src/core/patch-diff.ts
/**
* Diff two layer snapshots by id. Only entries whose membership state moved
* are reported; unchanged entries are skipped.
* @param before - snapshot taken before the operation.
* @param after - snapshot taken after the operation.
* @returns one change per moved id, sorted by id.
*/
function diffLayer(before, after) {
	const ids = /* @__PURE__ */ new Set();
	for (const id of before.rows.keys()) ids.add(id);
	for (const id of after.rows.keys()) ids.add(id);
	for (const bundle of before.bundles) ids.add(bundle);
	for (const bundle of after.bundles) ids.add(bundle);
	const stateOf = (snapshot, id) => {
		const row = snapshot.rows.get(id);
		if (row !== void 0) return row ? "enabled" : "disabled";
		if (snapshot.bundles.includes(id)) return "enabled";
		return "uninstalled";
	};
	const changes = [];
	for (const id of ids) {
		const from = stateOf(before, id);
		const to = stateOf(after, id);
		if (from !== to) changes.push({
			id,
			from,
			to
		});
	}
	return changes.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
/**
* Drop the normal install outcome — entries that merely appear (a new plugin
* mounting is the point of an install, not a conflict) — and keep every
* change to an entry that existed before.
* @param changes - the raw layer diff.
* @returns the conflict-worthy changes.
*/
function significantChanges(changes) {
	return changes.filter((change) => !(change.from === "uninstalled" && change.to === "enabled"));
}
/**
* The ids of `claimed` already held by another entry. Bundle rows with the
* same insert id double-mount at the next boot (duplicate entry id), so an
* install claiming a taken id is a boot-blocking conflict.
* @param claimed - the new plugin's claimed entry ids.
* @param taken - every id already claimed by other plugins and patch rows.
* @returns the overlapping ids, in claim order.
*/
function overlappingIds(claimed, taken) {
	return claimed.filter((id) => taken.has(id));
}
//#endregion
//#region src/host/rows.ts
/**
* Profile patch-row editing for the gateway host half. The npm web loader
* honors `disabled` on rows and applies the profile patch as the user layer,
* so next-start enablement is a bare `{ id, name, disabled }` override row —
* the same id-targeted, later-wins semantics the official desktop writer
* uses. Editing goes through the `yaml` document round-trip, which preserves
* comments and unrelated rows byte-for-byte in spirit; the !!js expression
* tag keeps loader expressions literal so profiles carrying them stay
* parseable.
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/**
* Persist one patch file conservatively: a timestamped-free single backup,
* then a tmp write and an atomic-ish rename over the target.
* @param patchPath - absolute cordis.patch.yml path.
* @param text - the new file text.
*/
async function writePatchAtomic(patchPath, text) {
	await copyFile(patchPath, `${patchPath}.bak-plugin-manager`).catch(() => {});
	await writeFile(`${patchPath}.tmp`, text, { mode: 384 });
	await rename(`${patchPath}.tmp`, patchPath);
}
/** YAML `!!js` expression tag: expressions stay literal until the Loader evaluates them. */
const JS_EXPRESSION_TAG = {
	tag: "tag:yaml.org,2002:js",
	resolve: (value) => value
};
/**
* Parse a patch file, failing loud on invalid YAML and non-array roots.
* @param text - file content.
* @param filename - absolute cordis.patch.yml path (diagnostics only).
* @returns the parsed document and root sequence.
*/
function parsePatch(text, filename) {
	const document = parseDocument(text, {
		customTags: [JS_EXPRESSION_TAG],
		prettyErrors: true,
		uniqueKeys: true
	});
	if (document.errors.length > 0) {
		const firstError = document.errors[0];
		throw new Error(`plugin-manager: cannot parse ${filename}: ${firstError?.message ?? "invalid YAML"}`);
	}
	const root = document.contents;
	if (!isSeq(root)) throw new Error(`plugin-manager: ${filename} must contain a top-level YAML array`);
	return {
		document,
		root
	};
}
/** Whether a root item is a plain map row (not an insert-list wrapper). */
function isBareRow(item) {
	return isMap(item) && !item.has("insert");
}
/** The string id of a bare row, when it carries one. */
function bareRowId(item) {
	if (!isBareRow(item)) return void 0;
	const id = item.get("id", true);
	return isScalar(id) && typeof id.value === "string" ? id.value : void 0;
}
/** The string name of a bare row, when it carries one. */
function bareRowName(item) {
	if (!isBareRow(item)) return void 0;
	const name = item.get("name", true);
	return isScalar(name) && typeof name.value === "string" ? name.value : void 0;
}
/**
* The next-start enablement a bare row declares: a row is enabled unless it
* carries an explicit `disabled: true` (mirrors the official reader). Non-row
* items (insert wrappers, config rows) count as enabled.
* @param item - one top-level patch item.
* @returns whether the item leaves its entry enabled.
*/
function bareRowEnabled(item) {
	if (!isBareRow(item)) return true;
	const disabled = item.get("disabled", true);
	return !(isScalar(disabled) && disabled.value === true);
}
/**
* The enablement a bundle patch itself declares for the ids it mentions: an
* insert entry's own `disabled` key, then later top-level bare
* `{ id, disabled }` rows applied in file order (the loader's later-wins
* semantics). Ids the patch never mentions stay absent, which means "this
* layer has no opinion" — not "enabled". The aggregate package ships its
* inactive-by-default family rows exactly this way.
* @param patchText - the package's own bundle patch text (`[]` for none).
* @returns declared enablement by entry id, absent when undeclared.
*/
function rowDefaultEnabledOf(patchText) {
	const defaults = /* @__PURE__ */ new Map();
	if (patchText.trim() === "" || patchText.trim() === "[]") return defaults;
	try {
		const { root } = parsePatch(patchText, "bundle patch");
		for (const item of root.items) {
			if (!isMap(item)) continue;
			const insert = item.get("insert", true);
			if (isSeq(insert)) {
				for (const entry of insert.items) {
					if (!isMap(entry)) continue;
					const id = entry.get("id", true);
					if (!(isScalar(id) && typeof id.value === "string")) continue;
					const disabled = entry.get("disabled", true);
					if (isScalar(disabled) && typeof disabled.value === "boolean") defaults.set(id.value, disabled.value !== true);
				}
				continue;
			}
			const id = bareRowId(item);
			if (id === void 0) continue;
			const disabled = item.get("disabled", true);
			if (isScalar(disabled) && typeof disabled.value === "boolean") defaults.set(id, disabled.value !== true);
		}
		return defaults;
	} catch {
		return defaults;
	}
}
/**
* Find the bare override row for one id.
* @param root - the top-level sequence.
* @param id - the entry id to match.
* @returns the row and its index, or undefined.
*/
function findBareRow(root, id) {
	const index = root.items.findIndex((item) => isBareRow(item) && bareRowId(item) === id);
	if (index === -1) return void 0;
	const row = root.items[index];
	return isMap(row) ? {
		row,
		index
	} : void 0;
}
/**
* The ids an installed package's own bundle patch claims, read from its
* cordis.patch.yml (each insert entry carries an id). An empty result means
* the package is a plain plugin whose row id is its package name.
* @param patchText - the package's own bundle patch text (`[]` for none).
* @returns the claimed insert ids, in order.
*/
function claimedIdsOf(patchText) {
	const ids = [];
	for (const row of insertRowsOf(patchText)) if (row.id !== void 0) ids.push(row.id);
	return ids;
}
/**
* Every entry id a layer declares: its top-level `- id:` rows (bare override
* rows and config rows alike) plus the entries of its `- insert:` lists. Ids
* nested inside a row's own `config:` are composition children of that entry,
* not layer entries, and are not declared here.
*
* This answers "does this layer still declare that row?" without composing, so
* it stays true in the states where a composition probe is not: a host that
* composes mid-upgrade, or while a bundle's package is being replaced, drops
* rows whose layers still exist.
* @param patchText - a patch layer's text.
* @param filename - absolute path (diagnostics only).
* @returns the declared ids, in file order, without duplicates.
* @throws when the layer does not parse; a caller must then treat this layer's
* declarations as unknown rather than empty.
*/
function declaredRowIds(patchText, filename) {
	const { root } = parsePatch(patchText, filename);
	const ids = [];
	const push = (value) => {
		if (value === void 0 || ids.includes(value)) return;
		ids.push(value);
	};
	const idOf = (node) => {
		const id = node.get("id", true);
		return isScalar(id) && typeof id.value === "string" ? id.value : void 0;
	};
	for (const item of root.items) {
		if (!isMap(item)) continue;
		const insert = item.get("insert", true);
		if (isSeq(insert)) {
			for (const entry of insert.items) if (isMap(entry)) push(idOf(entry));
			continue;
		}
		push(idOf(item));
	}
	return ids;
}
/**
* The insert entries of an installed package's own bundle patch, with both
* the claimed id and the entry's own name. The name matters twice: the
* loader imports the plugin by it (an unresolvable name is a boot failure),
* and a bare override row whose name mismatches it is skipped by the include
* patch semantics, so enablement rows must carry this exact name.
* @param patchText - the package's own bundle patch text (`[]` for none).
* @returns the insert rows, in order.
*/
function insertRowsOf(patchText) {
	if (patchText.trim() === "" || patchText.trim() === "[]") return [];
	try {
		const { root } = parsePatch(patchText, "bundle patch");
		const rows = [];
		for (const item of root.items) {
			if (!isMap(item)) continue;
			const insert = item.get("insert", true);
			if (!isSeq(insert)) continue;
			for (const entry of insert.items) {
				if (!isMap(entry)) continue;
				const id = entry.get("id", true);
				const name = entry.get("name", true);
				const config = entry.get("config", true);
				const plugin = isMap(config) ? config.get("plugin", true) : void 0;
				rows.push({
					id: isScalar(id) && typeof id.value === "string" ? id.value : void 0,
					name: isScalar(name) && typeof name.value === "string" ? name.value : void 0,
					plugin: isScalar(plugin) && typeof plugin.value === "string" ? plugin.value : void 0
				});
			}
		}
		return rows;
	} catch {
		return [];
	}
}
/**
* The inner entry of an insert-format item whose id matches, when one exists
* (the official desktop writer manages rows in this shape).
* @param root - the top-level sequence.
* @param id - the entry id to match.
* @returns the inner row, or undefined.
*/
function findInsertRow(root, id) {
	for (const item of root.items) {
		if (!isMap(item)) continue;
		const insert = item.get("insert", true);
		if (!isSeq(insert)) continue;
		for (const entry of insert.items) {
			if (!isMap(entry)) continue;
			const entryId = entry.get("id", true);
			if (isScalar(entryId) && entryId.value === id) return entry;
		}
	}
}
/**
* Persist the next-start enablement of one entry. Bare override rows are this
* package's own shape: enabling removes the override (or writes
* `disabled: false` when the bundle itself ships the row disabled), disabling
* creates or updates `{ id, name, disabled: true }`. When a newer desktop tool already
* manages the entry as an insert-format row, the inner row's `disabled` flag
* is edited instead (the official writer's shape). The returned text
* preserves every other row and comment.
* @param text - current patch file text.
* @param filename - absolute path (diagnostics only).
* @param id - the entry id to override.
* @param name - the display name recorded on the row.
* @param enabled - desired next-start enablement.
* @param baseEnabled - whether the bundle layer leaves the id enabled; a bundle
*   that ships the row disabled needs an explicit `disabled: false` override,
*   because removing the user row only restores "no user opinion".
* @returns the new file text.
*/
function setRowEnabled(text, filename, id, name, enabled, baseEnabled = true) {
	const { document, root } = parsePatch(text, filename);
	const insertRow = findInsertRow(root, id);
	if (insertRow !== void 0) {
		insertRow.set("disabled", document.createNode(!enabled));
		return document.toString({ lineWidth: 0 }) + "\n";
	}
	let found = findBareRow(root, id);
	let effBase = baseEnabled;
	if (found === void 0 && name !== void 0) {
		const byName = [];
		root.items.forEach((item, index) => {
			if (!isBareRow(item) || bareRowName(item) !== name || bareRowId(item) === void 0) return;
			if (isMap(item)) byName.push({
				row: item,
				index
			});
		});
		if (byName.length === 1) {
			found = byName[0];
			effBase = false;
		}
	}
	if (enabled) if (found === void 0) {
		if (effBase) return text;
		root.items.push(document.createNode({
			id,
			name,
			disabled: false
		}));
	} else if (effBase) root.items.splice(found.index, 1);
	else found.row.set("disabled", document.createNode(false));
	else if (found !== void 0) found.row.set("disabled", document.createNode(true));
	else root.items.push(document.createNode({
		id,
		name,
		disabled: true
	}));
	return document.toString({ lineWidth: 0 }) + "\n";
}
/** The complete key set of an enablement override row this package writes. */
const OVERRIDE_ROW_KEYS = /* @__PURE__ */ new Set([
	"id",
	"name",
	"disabled"
]);
/**
* The entry id of an enablement override row this package owns, when the item
* is one: a bare row carrying a string `id`, a boolean `disabled`, and no
* other key. Anything else is somebody else's row — a config row carrying
* options, a row with an unknown shape, an insert wrapper — and the manager
* never edits or removes it.
* @param item - one top-level patch item.
* @returns the override's entry id, or undefined when the item is not ours.
*/
function overrideRowId(item) {
	if (!isBareRow(item)) return void 0;
	const id = bareRowId(item);
	if (id === void 0) return void 0;
	const disabled = item.get("disabled", true);
	if (!(isScalar(disabled) && typeof disabled.value === "boolean")) return void 0;
	for (const pair of item.items) {
		const key = pair.key;
		if (!isScalar(key) || !OVERRIDE_ROW_KEYS.has(String(key.value))) return void 0;
	}
	return id;
}
/**
* Drop this package's own enablement overrides whose entry id the composed
* profile no longer carries — a retired row leaves a stale override behind,
* which the loader reports on every boot as `patch: entry "<id>" not found`.
* The prunable set is decided by the caller from the composed entry ids: an
* id the composition does not carry has no row left to override. Only rows
* {@link overrideRowId} recognizes are removed, comments and every other row
* are kept, and an already-pruned file returns its input text unchanged so the
* caller can skip the write entirely.
* @param text - current patch file text.
* @param filename - absolute path (diagnostics only).
* @param composedIds - the entry ids the composed profile carries.
* @returns the rewritten text and the pruned ids.
*/
function pruneOrphanRowOverrides(text, filename, composedIds) {
	const { document, root } = parsePatch(text, filename);
	const pruned = [];
	for (let index = root.items.length - 1; index >= 0; index -= 1) {
		const item = root.items[index];
		const id = overrideRowId(item);
		if (id === void 0 || composedIds.has(id)) continue;
		pruned.unshift(id);
		const comment = isMap(item) ? item.commentBefore : void 0;
		root.items.splice(index, 1);
		if (comment === void 0 || comment === null || comment === "") continue;
		const next = root.items[index];
		if (isMap(next) || isSeq(next)) next.commentBefore = appendComment(comment, next.commentBefore);
		else document.comment = appendComment(comment, document.comment);
	}
	if (pruned.length === 0) return {
		text,
		pruned
	};
	const serialized = document.toString({ lineWidth: 0 });
	return {
		text: `${serialized.endsWith("\n") ? serialized.slice(0, -1) : serialized}${text.endsWith("\n") ? "\n" : ""}`,
		pruned
	};
}
/**
* One node's comment block followed by another's.
* @param first - the comment block to keep first.
* @param second - the existing block, when there is one.
* @returns the combined block.
*/
function appendComment(first, second) {
	return second === void 0 || second === null || second === "" ? first : `${first}\n${second}`;
}
/**
* Point the profile's own rows at the packages that now carry those entry ids.
*
* The include patch semantics skip a row whose `name` does not match the name
* of the row a bundle inserted under that id, and the skip takes the whole row
* with it: a config row stops configuring anything and a `disabled` override
* stops disabling anything, both without a word in the browser. A package that
* changes its name — the aggregate's family rows moved from the
* `@linxin666/dsh-web-all/<family>` subpath to the real package in issue
* #1901 — therefore leaves every profile row that named it dead.
*
* The live names come from the installed bundles' own patch files, which is
* where the loader takes the row it inserts, so a repaired row names exactly
* the package the loader mounts under that id. A row whose id no bundle claims
* is left alone: its package may still be carried by a layer this manager
* cannot see, and a name it cannot prove is a name it must not write.
*
* @param text - current patch file text.
* @param filename - absolute path (diagnostics only).
* @param liveNames - the live entry names, by entry id.
* @returns the rewritten text and the repaired rows.
*/
function repairStaleRowNames(text, filename, liveNames) {
	const { document, root } = parsePatch(text, filename);
	const repaired = [];
	for (const item of root.items) {
		if (!isBareRow(item)) continue;
		const id = bareRowId(item);
		const from = bareRowName(item);
		if (id === void 0 || from === void 0) continue;
		const to = liveNames.get(id);
		if (to === void 0 || to === from) continue;
		item.set("name", document.createNode(to));
		repaired.push({
			id,
			from,
			to
		});
	}
	if (repaired.length === 0) return {
		text,
		repaired
	};
	const serialized = document.toString({ lineWidth: 0 });
	return {
		text: `${serialized.endsWith("\n") ? serialized.slice(0, -1) : serialized}${text.endsWith("\n") ? "\n" : ""}`,
		repaired
	};
}
//#endregion
//#region src/host/dsh-home.ts
/**
* DSH_HOME resolution shared by the plugin family's Host halves: the
* environment override wins, the platform home fallback follows. Mirrors
* what dsh-pet and dsh-liangshen each used to implement locally.
*/
/** Expand a leading ~ (or ~user) in a path, platform-style. */
function expandHome(path, home = homedir()) {
	const j = home.startsWith("/") ? join$1 : join;
	if (path === "~") return home;
	if (path.startsWith("~/") || path.startsWith("~\\")) return j(home, path.slice(2));
	return path;
}
/**
* Resolve the DSH home directory.
* @param env - process environment to read DSH_HOME from.
* @param home - platform home directory fallback (test seam).
* @returns the absolute DSH home path.
*/
function resolveDshHome(env = process.env, home = homedir()) {
	const isPosix = home.startsWith("/");
	const j = isPosix ? join$1 : join;
	const isAbs = isPosix ? isAbsolute$1 : isAbsolute;
	const raw = env.DSH_HOME;
	if (raw !== void 0 && raw.trim() !== "") {
		const expanded = expandHome(raw.trim(), home);
		return isAbs(expanded) ? expanded : j(process.cwd(), expanded);
	}
	return j(home, ".dsh");
}
/** Resolve the DSH home directory from the live environment. */
function dshHome() {
	return resolveDshHome();
}
//#endregion
//#region src/host/profile.ts
/**
* Profile resolution and manifest reads for the gateway host half. The npm
* web runtime has no plugin-installer service, so this package resolves the
* boot profile from the host process's own argv (the launcher fact) and reads
* the profile's package.json and cordis.patch.yml directly — reads only; every
* write goes through the official CLI or the patch-row editor.
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/**
* Strip a leading UTF-8 byte order mark (U+FEFF), which commonly appears in
* files edited or created on Windows (PowerShell / Notepad).
*/
function stripBom(text) {
	return text.charCodeAt(0) === 65279 ? text.slice(1) : text;
}
/** Read the packaged desktop app's persisted active profile, when present. */
function desktopSelectedProfile(env = process.env) {
	const explicit = env.DSH_DESKTOP_DEFAULT_PROFILE?.trim();
	if (explicit) return explicit;
	const appRoots = [
		env.APPDATA && join(env.APPDATA, "DSH Desktop"),
		env.XDG_CONFIG_HOME && join(env.XDG_CONFIG_HOME, "DSH Desktop"),
		env.HOME && join(env.HOME, "Library", "Application Support", "DSH Desktop"),
		env.HOME && join(env.HOME, ".config", "DSH Desktop")
	].filter((value) => typeof value === "string");
	for (const root of appRoots) try {
		const parsed = JSON.parse(stripBom(readFileSync(join(root, "profile-selection", "state.json"), "utf8")));
		if (typeof parsed.active === "string" && parsed.active.trim() !== "") return parsed.active.trim();
	} catch {}
}
/**
* The running installation's own `@deepseek-ai/dsh` package.json, as the
* launcher published it on `profileContext`, or undefined when the host
* publishes none (or publishes something unusable). This is a READ-ONLY
* fact — unlike the profile directory and the patch path it is never a write
* target — but it still arrives from outside this package, so it must be an
* absolute, traversal-free path before anything reads a version out of it.
* @param launched - the profile facts the Host published, when available.
* @returns the validated anchor path, or undefined.
*/
function launchedInstallAnchor(launched) {
	const anchor = launched === void 0 || typeof launched.installAnchor !== "string" ? "" : launched.installAnchor.trim();
	if (anchor === "") return void 0;
	if (!isAbsolute(anchor) || anchor.split(/[/\\]/).includes("..")) return void 0;
	return anchor;
}
/**
* Read the `version` field of one package manifest, tolerating every failure:
* a missing file, an unreadable one (a stripped asar entry), malformed JSON, or
* a non-string version all read as "no version". Callers fall back to their next
* source rather than reporting a version nobody declared.
* @param manifestPath - absolute path of a package.json.
* @returns the declared version, or undefined.
*/
function readManifestVersion(manifestPath) {
	try {
		const parsed = JSON.parse(stripBom(readFileSync(manifestPath, "utf8")));
		return typeof parsed.version === "string" && parsed.version.trim() !== "" ? parsed.version.trim() : void 0;
	} catch {
		return;
	}
}
/**
* Whether the host argv names the packaged Desktop launcher, whose entry
* script is `@deepseek-ai/dsh-desktop-host`. The Desktop client boots the
* `desktop` profile through `runProfile()` WITHOUT a `--profile` flag and
* without exporting DSH_PROFILE, so argv is the only launcher fact left and
* the desktop channel probe must stay on for that shape (the packaged host
* registers the official installer services programmatically, which the CLI
* boot dump cannot see).
* @param argv - process argv.
*/
function isPackagedDesktopArgv(argv) {
	return argv.some((argument) => argument.includes(`${sep}dsh-desktop-host${sep}`) || argument.includes("/dsh-desktop-host/"));
}
/**
* The profile directory a packaged Desktop launch carries in its OWN argv.
* Electron under ELECTRON_RUN_AS_NODE (and node alike) strips exec switches
* from `process.argv`, so the desktop host launches as
* `[execPath, dsh-desktop-host/lib/index.js, <dsh>, <profileDir>, ...]` and
* hands the profile directory to its own `loadProfileDirectory` as that
* positional argument. This is a launcher fact independent of the
* `profileContext` service, so a runtime that publishes no service can
* still be named correctly; a published service stays authoritative above it.
* @param argv - process argv.
* @returns the absolute profile directory, or undefined when argv names none.
*/
function desktopProfileDirFromArgv(argv) {
	if (!isPackagedDesktopArgv(argv)) return void 0;
	for (const argument of argv) {
		if (!isAbsolute(argument)) continue;
		if (basename(dirname(argument)) !== "profiles") continue;
		const name = basename(argument);
		if (name === "" || name === "." || name === "..") continue;
		return argument;
	}
}
/**
* Resolve the boot profile from the launcher facts: an explicit `--profile`
* flag wins, then the profile the official runtime published on the host
* context, then the profile directory a packaged launch carries in its own
* argv, then the DSH_PROFILE environment override, then the `web` subcommand
* alias, then the packaged Desktop app's persisted selection.
*
* Why the launched facts outrank DSH_PROFILE: in this runtime the variable is
* an OUTPUT, not a boot selector. `runProfile()` is the single launch path for
* CLI and Desktop alike and provides `profileContext` in both, and
* `@deepseek-ai/dsh-shell-env` DERIVES `DSH_PROFILE` from `profileContext.name`
* for the shell children it spawns; no runtime module reads it to choose a
* profile. Whenever both exist they therefore describe the same profile, and
* the service carries the more precise facts (the exact directory and patch
* file). A hand-set or stale value disagreeing with the running host is the
* one case where the order matters, and following it would mount the gateway -
* and write its rows - into a profile this host never reads.
* @param argv - process argv (test seam).
* @param env - process environment (test seam).
* @param launched - the profile facts the Host published, when available.
* @param desktopLauncher - whether argv names the packaged Desktop launcher.
* @returns the resolved profile facts.
*/
function resolveProfile(argv = process.argv, env = process.env, launched, desktopLauncher = isPackagedDesktopArgv(argv)) {
	const flagIndex = argv.indexOf("--profile");
	if (flagIndex !== -1 && argv[flagIndex + 1] !== void 0 && argv[flagIndex + 1] !== "") return factsFor(argv[flagIndex + 1], env, desktopLauncher);
	const published = launchedFacts(launched, desktopLauncher, env);
	if (published !== void 0) return published;
	const desktopDir = desktopProfileDirFromArgv(argv);
	if (desktopDir !== void 0) {
		const argvFacts = launchedFacts({
			name: basename(desktopDir),
			dir: desktopDir
		}, desktopLauncher, env);
		if (argvFacts !== void 0) return argvFacts;
	}
	if (env.DSH_PROFILE !== void 0 && env.DSH_PROFILE.trim() !== "") {
		const name = env.DSH_PROFILE.trim();
		return factsFor(name, env, desktopLauncher || argv.length <= 1 && desktopSelectedProfile(env) === name);
	}
	if (argv.includes("web")) return factsFor("web", env, desktopLauncher);
	const selected = desktopSelectedProfile(env);
	if (selected !== void 0) return factsFor(selected, env, true);
	throw new Error("plugin-manager: cannot determine the boot profile; pass --profile <name> or set DSH_PROFILE");
}
/**
* Facts from the profile the Host published on `profileContext`, when that
* service carries a usable name (or directory). The published directory is the
* launched profile's real location, which is exactly what the runtime passes
* to the profile loader itself — the name-based builder would only reproduce
* it. It is still validated before it becomes the root of every later lookup.
* @param launched - the host's published profile facts.
* @param desktopLauncher - whether argv names the packaged Desktop launcher.
* @param env - process environment, for the name-only fallback layout.
* @returns the facts, or undefined when nothing usable was published.
*/
function launchedFacts(launched, desktopLauncher, env) {
	if (launched === void 0) return void 0;
	const name = typeof launched.name === "string" ? launched.name.trim() : "";
	const dir = typeof launched.dir === "string" ? launched.dir.trim() : "";
	if (name === "" && dir === "") return void 0;
	if (name !== "") assertSafeProfileName(name);
	const profileRoot = join(resolveDshHome(env), "profiles");
	const profileDir = dir !== "" ? dir : join(profileRoot, name);
	if (!isAbsolute(profileDir) || profileDir.split(/[/\\]/).includes("..")) throw new Error(`plugin-manager: published profile directory is not a safe absolute path ${JSON.stringify(launched.dir ?? "")}`);
	const baseSegments = profileDir.split(/[/\\]/).filter(Boolean);
	const dirBase = baseSegments[baseSegments.length - 1] ?? basename(profileDir);
	if (name !== "" && name !== dirBase) throw new Error(`plugin-manager: published profile name and directory disagree ${JSON.stringify(name)} vs ${JSON.stringify(profileDir)}`);
	const isPosixLiteral = profileDir.includes("/") && !profileDir.includes("\\");
	const ownPatchPath = isPosixLiteral ? `${profileDir}/cordis.patch.yml` : join(profileDir, "cordis.patch.yml");
	const publishedPatchPath = typeof launched.patchPath === "string" ? launched.patchPath.trim() : "";
	if (publishedPatchPath !== "" && publishedPatchPath !== ownPatchPath && normalize(publishedPatchPath) !== normalize(ownPatchPath)) throw new Error(`plugin-manager: published patch path is not the launched profile's own patch file ${JSON.stringify(launched.patchPath)}`);
	return {
		profileName: name !== "" ? name : dirBase,
		profileDir,
		patchPath: ownPatchPath,
		packageJsonPath: isPosixLiteral ? `${profileDir}/package.json` : join(profileDir, "package.json"),
		desktop: desktopLauncher
	};
}
/** Facts for one explicitly named profile, resolved under `$DSH_HOME/profiles`. */
function factsFor(name, env, desktop) {
	const trimmed = name.trim();
	assertSafeProfileName(trimmed);
	const profileDir = join(resolveDshHome(env), "profiles", trimmed);
	return {
		profileName: trimmed,
		profileDir,
		patchPath: join(profileDir, "cordis.patch.yml"),
		packageJsonPath: join(profileDir, "package.json"),
		desktop
	};
}
/**
* Reject a profile name that is not exactly one directory segment under
* `profiles/`. `.` is rejected alongside separators and `..`: `join` normalizes
* it away, so accepting it would silently resolve to the `profiles` directory
* itself rather than to a profile.
*/
function assertSafeProfileName(name) {
	if (name === "" || name === "." || name === ".." || name.includes("/") || name.includes("\\")) throw new Error(`plugin-manager: invalid profile name ${JSON.stringify(name)}`);
}
/**
* Read the profile manifest; a missing or malformed file fails loud.
* @param packageJsonPath - absolute path of the profile's package.json.
* @returns the parsed bundles and dependencies.
*/
async function readProfileManifest(packageJsonPath) {
	const text = await readFile(packageJsonPath, "utf8");
	const parsed = JSON.parse(stripBom(text));
	const bundles = Array.isArray(parsed.dsh?.profile?.bundles) ? parsed.dsh.profile.bundles.filter((item) => typeof item === "string") : [];
	const rawDeps = parsed.dependencies;
	const dependencies = {};
	if (typeof rawDeps === "object" && rawDeps !== null) {
		for (const [name, spec] of Object.entries(rawDeps)) if (typeof spec === "string") dependencies[name] = spec;
	}
	return {
		bundles,
		dependencies
	};
}
/**
* Remove selected entries from the profile manifest's `dsh.profile.bundles`,
* conservatively: a single backup copy, then a tmp write and an atomic-ish
* rename over the target — the same discipline as the patch-row editor. Every
* other key (dependencies included) round-trips untouched; entries not in
* `names` keep their order. A missing bundles array is a no-op write.
* @param packageJsonPath - absolute path of the profile's package.json.
* @param names - bundle entries to strip (package names).
*/
async function stripProfileBundles(packageJsonPath, names) {
	const text = await readFile(packageJsonPath, "utf8");
	const parsed = JSON.parse(stripBom(text));
	const profile = parsed.dsh?.profile;
	if (profile === void 0 || !Array.isArray(profile.bundles)) return;
	profile.bundles = profile.bundles.filter((entry) => !(typeof entry === "string" && names.includes(entry)));
	await copyFile(packageJsonPath, `${packageJsonPath}.bak-plugin-manager`).catch(() => {});
	await writeFile(`${packageJsonPath}.tmp`, `${JSON.stringify(parsed, null, 2)}\n`, { mode: 384 });
	await rename(`${packageJsonPath}.tmp`, packageJsonPath);
}
/**
* Move one bundle entry to a position in `dsh.profile.bundles`, preserving
* every unrelated entry. The plugin-manager migration uses this to keep the
* renamed aggregate at the same layer position it occupied before the
* remove/update cycle instead of leaving the CLI append at the end.
* @param packageJsonPath - absolute path of the profile manifest.
* @param name - bundle entry to move.
* @param index - desired zero-based position.
*/
async function reorderProfileBundle(packageJsonPath, name, index) {
	const text = await readFile(packageJsonPath, "utf8");
	const parsed = JSON.parse(stripBom(text));
	const profile = parsed.dsh?.profile;
	if (profile === void 0 || !Array.isArray(profile.bundles)) return;
	const bundles = profile.bundles.filter((entry) => typeof entry === "string");
	const current = bundles.indexOf(name);
	if (current >= 0) bundles.splice(current, 1);
	const target = Math.max(0, Math.min(index, bundles.length));
	bundles.splice(target, 0, name);
	profile.bundles = bundles;
	await copyFile(packageJsonPath, `${packageJsonPath}.bak-plugin-manager`).catch(() => {});
	await writeFile(`${packageJsonPath}.tmp`, `${JSON.stringify(parsed, null, 2)}
`, { mode: 384 });
	await rename(`${packageJsonPath}.tmp`, packageJsonPath);
}
/**
* Read the profile patch text; a missing file is an empty layer.
* @param patchPath - absolute path of cordis.patch.yml.
* @returns the file text, or `[]` when absent.
*/
async function readPatchText(patchPath) {
	try {
		return stripBom(await readFile(patchPath, "utf8"));
	} catch (error) {
		if (error?.code === "ENOENT") return "[]\n";
		throw error;
	}
}
/** Whether a profile directory exists (the gateway needs an initialized profile). */
function profileExists(profileDir) {
	return existsSync(join(profileDir, "package.json"));
}
//#endregion
//#region src/host/bundle-guard.ts
/**
* Post-mutation duplicate-mount guard for the gateway host half. The official
* CLI's bundle reconciliation appends EVERY dependency that declares
* `dsh.bundle` to the profile manifest's `dsh.profile.bundles` — including
* packages the composition already mounts through a patch row (the family
* aggregate mounts dsh-better-sidebar as the insert row
* `{ id: 'better-sidebar', name: 'dsh-better-sidebar' }` while the package
* also sits in the profile's dependencies). The bundles layer then mounts the
* package a second time and the next boot dies on duplicate routes
* (`webserver: duplicate prefix route "/sidebar/api"`). This module decides,
* from the before-state composition, which newly added bundles entries are
* such duplicate mounts; the gateway strips exactly those entries back out.
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/**
* The bundles entries a mutation newly added: present after, absent before.
* Entries the user already had are never the guard's business.
* @param before - bundles list before the mutation.
* @param after - bundles list after the mutation.
* @returns the newly added entries, in after-state order.
*/
function newlyAddedBundles(before, after) {
	return after.filter((name) => !before.includes(name));
}
/**
* Record one candidate row: an enabled row mounts its named package; a row
* the profile layer disables (bare `disabled: true` override matching the
* row id) mounts nothing, so it never justifies stripping a bundles entry.
*/
function collectRow(mounted, rowEnabled, row) {
	if (row.name === void 0 || row.name === "") return;
	if (row.id !== void 0 && rowEnabled.get(row.id) === false) return;
	mounted.add(row.name);
}
/**
* The package names the before-state composition already mounts through patch
* rows: the profile patch's own rows (bare and insert-format) plus every
* before-state dependency's own bundle patch insert entries (the aggregate's
* rows section lives there, not in the profile layer). A tolerant read: a
* broken patch file yields no names rather than failing the mutation.
* @param facts - resolved profile locations.
* @param before - the before-state capture.
* @returns the set of row-mounted package names.
*/
async function rowMountedPackageNames(facts, before) {
	const mounted = /* @__PURE__ */ new Set();
	try {
		const { root } = parsePatch(before.patchText, facts.patchPath);
		for (const item of root.items) {
			if (!isMap(item)) continue;
			const name = bareRowName(item);
			if (name !== void 0 && bareRowEnabled(item)) mounted.add(name);
		}
	} catch {}
	for (const row of insertRowsOf(before.patchText)) collectRow(mounted, before.rowEnabled, row);
	for (const dependency of before.dependencies) {
		const patchPath = join(facts.profileDir, "node_modules", ...dependency.split("/"), "cordis.patch.yml");
		let text;
		try {
			text = await readFile(patchPath, "utf8");
		} catch {
			continue;
		}
		for (const row of insertRowsOf(text)) collectRow(mounted, before.rowEnabled, row);
	}
	return mounted;
}
/**
* The newly added bundles entries that duplicate an existing row mount and
* must be stripped to keep the next boot alive.
* @param facts - resolved profile locations.
* @param before - the before-state capture.
* @param beforeBundles - the bundles list before the mutation.
* @param afterBundles - the bundles list after the mutation.
* @returns the entries to remove from `dsh.profile.bundles`.
*/
async function duplicateMountBundles(facts, before, beforeBundles, afterBundles) {
	const added = newlyAddedBundles(beforeBundles, afterBundles);
	if (added.length === 0) return [];
	const mounted = await rowMountedPackageNames(facts, before);
	return added.filter((name) => mounted.has(name));
}
/**
* Whether an installed dependency declares its own bundle patch (`dsh.bundle`
* in its package.json) — the fact the official CLI's reconciliation selects a
* dependency on. A package that declares none is a plain dependency of some
* mounted bundle and never enters the selection.
* @param facts - resolved profile locations.
* @param name - dependency name (possibly scoped).
* @returns whether the installed package declares `dsh.bundle`; a package that
*   cannot be read proves nothing and answers false.
*/
async function declaresBundle(facts, name) {
	let text;
	try {
		text = await readFile(join(facts.profileDir, "node_modules", ...name.split("/"), "package.json"), "utf8");
	} catch {
		return false;
	}
	try {
		const bundle = JSON.parse(stripBom(text)).dsh?.bundle;
		return typeof bundle === "object" && bundle !== null;
	} catch {
		return false;
	}
}
//#endregion
//#region src/host/state.ts
/**
* Gateway listing: the installed-plugin inventory read from the profile's
* package.json, its node_modules manifests, and the patch rows' enablement.
* The npm web runtime has no installer inventory service, so this module is
* the read side of the gateway (the write side is the official CLI).
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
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
const LOCKED_ENTRY_IDS = /* @__PURE__ */ new Set([
	"ui-plugin-manager-update-check",
	"web-ui-plugin-manager",
	"ui-web-ui-settings",
	"web-ui-settings"
]);
/** The node_modules path of one (possibly scoped) package name. */
function modulePathOf(profileDir, name) {
	return join(profileDir, "node_modules", ...name.split("/"));
}
/** Whether an install spec names a git/file/link source rather than a registry package. */
function sourceKindOf(spec) {
	return /^(link:|file:|git:|github:|git\+|https?:\/\/github\.com)/.test(spec) ? "git" : "npm";
}
/**
* The entry ids one installed dependency claims: the insert ids of its own
* bundle patch, falling back to the package name. Shared by the listing read
* side and the set-enabled write side so both agree on the id space — writing
* package-name rows while reading bundle-patch ids made the switches inert.
* @param facts - resolved profile locations.
* @param name - dependency name (possibly scoped).
* @returns the claimed entry ids, never empty.
*/
async function claimedEntryIdsOf(facts, name) {
	const patchPath = join(modulePathOf(facts.profileDir, name), "cordis.patch.yml");
	try {
		const ids = claimedIdsOf(stripBom(await readFile(patchPath, "utf8")));
		if (ids.length > 0) return ids;
	} catch {}
	return [name];
}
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
async function claimedEntryRowsOf(facts, name) {
	const patchPath = join(modulePathOf(facts.profileDir, name), "cordis.patch.yml");
	try {
		const text = stripBom(await readFile(patchPath, "utf8"));
		const rows = insertRowsOf(text);
		const defaults = rowDefaultEnabledOf(text);
		const claimed = rows.filter((row) => row.id !== void 0);
		if (claimed.length > 0) return claimed.map((row) => ({
			id: row.id,
			name: row.name ?? name,
			baseEnabled: defaults.get(row.id) ?? true
		}));
	} catch {}
	return [{
		id: name,
		name,
		baseEnabled: true
	}];
}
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
async function buildPluginRow(facts, name, spec, rowEnabled) {
	const moduleDir = modulePathOf(facts.profileDir, name);
	let version = "unknown";
	try {
		const text = await readFile(join(moduleDir, "package.json"), "utf8");
		const parsed = JSON.parse(stripBom(text));
		if (typeof parsed.version === "string") version = parsed.version;
	} catch {
		version = "unknown";
	}
	let bundlePatch = "[]";
	const bundlePatchPath = join(moduleDir, "cordis.patch.yml");
	if (existsSync(bundlePatchPath)) try {
		bundlePatch = stripBom(await readFile(bundlePatchPath, "utf8"));
	} catch {
		bundlePatch = "[]";
	}
	const insertRows = insertRowsOf(bundlePatch).filter((row) => row.id !== void 0);
	const entryIds = insertRows.length > 0 ? insertRows.map((row) => row.id) : [name];
	const bundleDefaults = rowDefaultEnabledOf(bundlePatch);
	const enabled = entryIds.every((id) => rowEnabled.get(id) ?? bundleDefaults.get(id) ?? true);
	const children = insertRows.length > 1 ? insertRows.map((row) => ({
		id: row.id,
		name: row.plugin ?? row.name ?? row.id,
		enabled: rowEnabled.get(row.id) ?? bundleDefaults.get(row.id) ?? true,
		...LOCKED_ENTRY_IDS.has(row.id) ? { locked: true } : {}
	})) : void 0;
	return {
		id: name,
		name,
		version,
		source: {
			kind: sourceKindOf(spec),
			spec
		},
		installedAt: "",
		enabled,
		...children !== void 0 ? { children } : {}
	};
}
/**
* Find the dependency whose bundle patch claims one entry id (row-level
* set-enabled target). Reads every dependency's bundle patch; profiles carry
* a handful of dependencies, so the scan is cheap and needs no index.
* @param facts - resolved profile locations.
* @param dependencies - profile dependency names.
* @param entryId - the claimed entry id to locate.
* @returns the owning dependency name and the claimed row, or undefined.
*/
async function findRowOwner(facts, dependencies, entryId) {
	for (const name of dependencies) {
		const row = (await claimedEntryRowsOf(facts, name)).find((candidate) => candidate.id === entryId);
		if (row !== void 0) return {
			packageName: name,
			row
		};
	}
}
/**
* Build the gateway listing and the layer snapshot.
* @param facts - resolved profile locations.
* @param patchText - current profile patch text.
* @returns plugin rows (wire shape of the official list) and the layer state.
*/
async function snapshotGateway(facts, patchText) {
	const manifest = await readProfileManifest(facts.packageJsonPath);
	const parsed = parsePatch(patchText, facts.patchPath);
	const rowEnabled = /* @__PURE__ */ new Map();
	for (const item of parsed.root.items) {
		const id = bareRowId(item);
		if (id !== void 0) rowEnabled.set(id, bareRowEnabled(item));
	}
	const plugins = [];
	for (const name of Object.keys(manifest.dependencies).sort()) plugins.push(await buildPluginRow(facts, name, manifest.dependencies[name], rowEnabled));
	return {
		plugins,
		layer: {
			rows: rowEnabled,
			bundles: manifest.bundles
		}
	};
}
//#endregion
//#region src/host/console-output.ts
/** Count the U+FFFD replacement characters one candidate decode produced. */
function replacementCount(text) {
	let count = 0;
	for (const character of text) if (character === "�") count += 1;
	return count;
}
/**
* Decode one console byte buffer. Strict UTF-8 wins whenever it is valid;
* otherwise the bytes are not UTF-8 at all and the console wrote its own code
* page, so the candidate that loses the least text is taken.
* @param bytes - the captured bytes.
* @returns the decoded text.
*/
function decodeConsoleBytes(bytes) {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		let best;
		let bestLoss = Number.POSITIVE_INFINITY;
		for (const label of ["gbk", "utf-8"]) {
			let text;
			try {
				text = new TextDecoder(label).decode(bytes);
			} catch {
				continue;
			}
			const loss = replacementCount(text);
			if (loss < bestLoss) {
				best = text;
				bestLoss = loss;
			}
		}
		/* v8 ignore next 3 -- reachable only without the legacy code page AND without the lenient pass */
		if (best === void 0) return Buffer.from(bytes).toString("utf8");
		return best;
	}
}
/**
* Create a capture bounded to a byte budget. Overflow drops from the FRONT
* (the tail is what carries a failure reason), and the cut never lands inside
* a character: leading UTF-8 continuation bytes are dropped with it, and a
* legacy code page's dangling lead byte — indistinguishable from a real byte
* without knowing the encoding until the whole buffer is decoded — is removed
* with the one replacement character it produced, so an over-long stream still
* reads cleanly at the seam.
* @param maxBytes - maximum retained bytes.
* @returns the capture.
*/
function createOutputCapture(maxBytes) {
	let buffer = Buffer.alloc(0);
	let trimmed = false;
	return {
		push(chunk) {
			buffer = buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([buffer, Buffer.from(chunk)]);
			if (buffer.length <= maxBytes) return;
			let start = buffer.length - maxBytes;
			while (start < buffer.length && (buffer[start] & 192) === 128) start += 1;
			buffer = Buffer.from(buffer.subarray(start));
			trimmed = true;
		},
		read() {
			const text = decodeConsoleBytes(buffer);
			return trimmed && text.startsWith("�") ? text.slice(1) : text;
		}
	};
}
//#endregion
//#region src/host/gateway.ts
/**
* The CLI gateway: installs and removals executed by spawning the official
* `dsh plugin --profile <name> add|remove` CLI — the single writer for the
* profile — with a bounded job table the HTTP layer polls. Every run captures
* a layer snapshot before and after so the caller can render exactly what the
* CLI changed (the conflict ledger). The npm web runtime has no installer
* service, so this gateway is its write path; on runtimes with official
* channels the browser half never calls it.
*
* One exception: an application-owned profile (a packaged Desktop launch)
* cannot be written by the CLI at all — the official launcher refuses it — so
* installs, updates and removals there run through the official in-process
* plugin manager instead (see {@link NativePluginManager}).
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/** Hard deadline for one CLI add (git clones can take minutes). */
const ADD_TIMEOUT_MS = 6 * 6e4;
/** Hard deadline for one CLI remove. */
const REMOVE_TIMEOUT_MS = 2 * 6e4;
/** Bounded capture of the CLI output (the tail survives), counted in bytes. */
const MAX_OUTPUT_BYTES = 32e3;
/** Ring cap on finished jobs: the newest 100 settled jobs stay queryable; the oldest finished job is evicted beyond the cap so the job table cannot grow without bound. In-progress jobs are never evicted. */
const MAX_FINISHED_JOBS = 100;
/**
* Shell command-chaining metacharacters that must never reach a spawned CLI
* argument. The gateway spawns shell-free, but the official CLI forwards to
* pnpm with a cmd.exe shell on Windows, so a spec carrying these can still be
* re-parsed one layer down (a failed install reported as success, or worse).
*/
const UNSAFE_SPEC_CHARS = /[&|<>"'`%!\n\r\0]/;
/**
* Validate an install spec or package id against shell metacharacters.
* @param spec - the user-supplied spec or id.
* @returns the rejection message, or undefined when the spec is safe.
*/
function unsafeSpecReason(spec) {
	return UNSAFE_SPEC_CHARS.test(spec) ? "plugin-manager: spec 含有危险的 shell 元字符或控制字符，已拒绝" : void 0;
}
/**
* The pnpm diagnostic for a dependency whose build script it skipped, as it
* appears in the CLI's captured output:
*
*     [ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: cpu-features@0.0.10
*
* The code is bracketed and the package list is comma separated, so the bracket
* is part of the match, and it stops at the end of that line, so the \r a
* Windows console writes before the newline neither hides nor extends it.
*/
const IGNORED_BUILDS_PATTERN = /\[ERR_PNPM_IGNORED_BUILDS\][ \t]*Ignored build scripts:[^\n\r]*/;
/**
* Whether one CLI run's captured output carries the skipped-build-script
* condition.
*
* `dsh plugin` forwards to pnpm, so a non-zero exit is pnpm's own verdict —
* except this one, which pnpm prints *after* it has written the profile: a
* dependency that declares a build script is not built until it is approved, and
* the unapproved one fails the command while the package is already on disk and
* the profile already carries it. Measured 2026-10-31 against the CLI's bundled
* pnpm 11.9.0 and against pnpm 11.24.0: `dsh plugin --profile web add
* cpu-features` exits 1 with its dependency landed, and the family aggregate
* exits the same way naming cloudflared, cpu-features and ssh2.
*
* The condition is necessary and not sufficient: only the profile can say
* whether the change the caller asked for really landed. The job runner reads it
* and keeps the exit a failure when it did not.
* @param output - the captured stdout and stderr of one CLI run.
* @returns true when pnpm named the build scripts it skipped.
*/
function reportsIgnoredBuilds(output) {
	return IGNORED_BUILDS_PATTERN.test(output);
}
/**
* The Electron resource roots a packaged Desktop install may carry, as
* absolute directories. Two independent launcher facts name them, and either
* alone is enough:
*
* - `process.resourcesPath` is Electron's own answer for the directory holding
*   `app.asar` and the bundled runtime (the Desktop host runs as an Electron
*   Node-mode child, so it always has one);
* - the running host entry script sits INSIDE that tree
*   (`<resources>/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/index.js`),
*   so the first ancestor directory named `resources` is the same location even
*   when the process is not Electron.
*
* A root is only ever used to build a candidate path that must then exist, so
* an unrelated `resources` directory elsewhere in the tree resolves to nothing.
* @param hostEntryPath - the running host's entry script.
* @param resourcesPath - Electron's resource directory, when the host has one.
* @param pathApi - platform path semantics.
* @returns candidate resource roots, in probe order.
*/
function desktopResourceRoots(hostEntryPath, resourcesPath, pathApi) {
	const roots = [];
	if (resourcesPath !== void 0 && resourcesPath !== "") roots.push(resourcesPath);
	if (hostEntryPath !== void 0 && hostEntryPath !== "") {
		let current = pathApi.dirname(hostEntryPath);
		for (let depth = 0; depth < 12; depth += 1) {
			const parent = pathApi.dirname(current);
			if (parent === current) break;
			current = parent;
			if (pathApi.basename(current).toLowerCase() === "resources") {
				roots.push(current);
				break;
			}
		}
	}
	return roots;
}
/**
* Electron's resource directory when this process is an Electron child, read
* defensively: the type is not in `@types/node`, and a plain Node host has no
* such property at all.
*/
function processResourcesPath() {
	const value = process.resourcesPath;
	return typeof value === "string" && value !== "" ? value : void 0;
}
/** The binary search roots for the dsh CLI. */
function findDshBinary(env = process.env, platform = process.platform, exists = existsSync, hostEntryPath = process.argv[1], resourcesPath = processResourcesPath()) {
	const candidates = [];
	const separator = platform === "win32" ? ";" : ":";
	const pathApi = platform === "win32" ? win32 : posix;
	for (const dir of (env.PATH ?? "").split(separator)) {
		if (dir === "") continue;
		if (platform === "win32") candidates.push(`${dir}\\dsh.cmd`, `${dir}\\dsh.exe`);
		else candidates.push(`${dir}/dsh`);
	}
	if (hostEntryPath !== void 0 && hostEntryPath !== "") {
		let current = pathApi.dirname(hostEntryPath);
		for (let depth = 0; depth < 10; depth += 1) {
			const binDir = pathApi.join(current, "node_modules", ".bin");
			if (platform === "win32") candidates.push(pathApi.join(binDir, "dsh.cmd"), pathApi.join(binDir, "dsh.exe"));
			else candidates.push(pathApi.join(binDir, "dsh"));
			const parent = pathApi.dirname(current);
			if (parent === current) break;
			current = parent;
		}
	}
	if (platform === "darwin") candidates.push("/opt/homebrew/bin/dsh", "/usr/local/bin/dsh");
	if (hostEntryPath !== void 0 && hostEntryPath !== "") {
		const entryDir = pathApi.dirname(hostEntryPath);
		const packageRoot = pathApi.dirname(entryDir);
		candidates.push(pathApi.join(packageRoot, "lib", "bin.js"));
	}
	for (const root of desktopResourceRoots(hostEntryPath, resourcesPath, pathApi)) {
		const cliBin = pathApi.join(root, "runtime", "cli", "bin");
		if (platform === "win32") candidates.push(pathApi.join(cliBin, "dsh.cmd"), pathApi.join(cliBin, "dsh.exe"));
		else candidates.push(pathApi.join(cliBin, "dsh"));
	}
	for (const candidate of candidates) if (exists(candidate)) return candidate;
	return null;
}
/** Ancestor directories {@link hostBundleDir} probes for an installation copy. */
const HOST_PROBE_DEPTH = 16;
/**
* Resolve one path through its symlinks, or undefined when it cannot be read.
* @param path - the path to resolve.
* @returns the real path, or undefined.
*/
function realpathOf(path) {
	try {
		return realpathSync(path);
	} catch {
		return;
	}
}
/**
* The installation copy of one bundle package, when the DSH installation this
* runtime runs out of carries it.
*
* A CLI-created profile names the official bundles in `dsh.profile.bundles`
* without ever installing them: `@deepseek-ai/dsh-base` and
* `@deepseek-ai/dsh-web-app` are mounted from the DSH installation the loader
* runs out of, so no profile copy exists and their rows are declared by the
* installation's own package. That copy is the one whose rows mount, so a
* missing profile copy is not proof of an unknown declaration set (see
* {@link CliGateway.liveOverrideIds}).
*
* Resolution follows Node's own lookup from the CLI entry: every ancestor
* directory contributes `node_modules/<name>`, plus the npm-global and
* homebrew `<ancestor>/lib/node_modules/<name>`. The entry is resolved through
* its symlinks first, because npm-global and homebrew install the `dsh` shim
* as a link into the package tree while the shim's own directory carries no
* packages.
* @param binary - the resolved dsh CLI path, or null when this runtime has none.
* @param name - the bundle package name from `dsh.profile.bundles`.
* @param exists - existence probe (test seam).
* @param resolveReal - symlink resolver (test seam).
* @returns the installation package directory, or undefined when it has none.
*/
function hostBundleDir(binary, name, exists = existsSync, resolveReal = realpathOf) {
	if (binary === null || binary === "") return void 0;
	const segments = name.split("/");
	let current = dirname(resolveReal(binary) ?? binary);
	for (let depth = 0; depth < HOST_PROBE_DEPTH; depth += 1) {
		for (const modules of [join(current, "node_modules"), join(current, "lib", "node_modules")]) {
			const dir = join(modules, ...segments);
			if (exists(join(dir, "package.json"))) return dir;
		}
		const parent = dirname(current);
		if (parent === current) break;
		current = parent;
	}
}
/**
* Append bounded CLI output (stdout + stderr interleaved is not preserved;
* tail wins). Bytes are accumulated and decoded once at read time: a Windows
* console writes its OEM code page (CP936/GBK on zh-CN), so per-chunk
* `toString()` both mis-decodes the encoding and splits characters that
* straddle two reads into replacement characters (issue #1600).
*/
function capture(chunk, buffer) {
	buffer.push(chunk);
}
/** Bytes read for the shebang probe (a Node script names its interpreter on line 1). */
const SHEBANG_PROBE_BYTES = 256;
/**
* Read a file's leading bytes for the shebang probe. Every failure — a missing
* file, a directory, a permission error, an unreadable asar entry — reads as
* "no head", so the caller falls back to spawning the path directly.
* @param path - file to probe.
* @returns the leading text, or undefined.
*/
function readFileHead(path) {
	let fd;
	try {
		fd = openSync(path, "r");
		const buffer = Buffer.alloc(SHEBANG_PROBE_BYTES);
		const read = readSync(fd, buffer, 0, SHEBANG_PROBE_BYTES, 0);
		return buffer.subarray(0, read).toString("utf8");
	} catch {
		return;
	} finally {
		if (fd !== void 0) try {
			closeSync(fd);
		} catch {}
	}
}
/**
* Whether a resolved CLI path is a Node script: a `.js` module, or a file whose
* shebang names node. A Node script cannot be spawned as an executable on its
* own: the kernel hands the shebang to the interpreter it names, and
* `#!/usr/bin/env node` resolves node through PATH — which a GUI-launched host
* (the packaged Desktop app) does not carry, so the child dies before the CLI
* starts with `env: node: No such file or directory` (exit 127).
* @param path - the resolved CLI path.
* @param readHead - head probe (test seam).
* @returns true when the path needs a Node interpreter.
*/
function isNodeScript(path, readHead = readFileHead) {
	if (/\.(?:c|m)?js$/i.test(path)) return true;
	const head = readHead(path);
	if (head === void 0) return false;
	const firstLine = head.split("\n", 1)[0] ?? "";
	return /^#!.*\bnode\b/.test(firstLine);
}
/**
* The spawn command for the dsh CLI on this platform. A Node script (the
* npm/homebrew `dsh` shim, a `.bin` symlink, a packaged `lib/bin.js`) is run
* by an interpreter that exists regardless of PATH: a `node` sitting beside the
* CLI when the installation ships one (npm-global and homebrew layouts), else
* the host's own interpreter — `process.execPath`, which the ELECTRON_RUN_AS_NODE
* branch in {@link spawnDsh} covers for an Electron host. Windows additionally
* resolves the npm-generated shim into node plus bin.js and spawns them
* directly: going through cmd.exe splits unquoted paths with spaces
* (`'D:\Program' is not recognized`).
* @param binary - the dsh CLI path found by {@link findDshBinary}.
* @param platform - process platform (test seam).
* @param localNodeExists - existence probe (test seam).
* @param binJsExists - existence probe for the resolved bin script (test seam).
* @param readHead - shebang probe (test seam).
* @returns the executable and the argument prefix to run the dsh bin script.
*/
function dshSpawnCommand(binary, platform = process.platform, localNodeExists = existsSync, binJsExists = existsSync, readHead = readFileHead) {
	if (platform !== "win32") {
		if (!isNodeScript(binary, readHead)) return {
			command: binary,
			argsPrefix: []
		};
		const sibling = posix.join(posix.dirname(binary), "node");
		return {
			command: localNodeExists(sibling) ? sibling : process.execPath,
			argsPrefix: [binary]
		};
	}
	const dir = win32.dirname(binary);
	const localNode = win32.join(dir, "node.exe");
	if (win32.basename(binary).toLowerCase() === "bin.js") return {
		command: process.execPath,
		argsPrefix: [binary]
	};
	const binJs = [win32.join(dir, "node_modules", "@deepseek-ai", "dsh", "lib", "bin.js"), win32.join(dir, "..", "@deepseek-ai", "dsh", "lib", "bin.js")].find((candidate) => binJsExists(candidate));
	if (binJs === void 0) return {
		command: binary,
		argsPrefix: []
	};
	return {
		command: localNodeExists(localNode) ? localNode : process.execPath,
		argsPrefix: [binJs]
	};
}
/** The Windows directory used when the environment names no system root at all. */
const WINDOWS_ROOT_FALLBACK = "C:\\Windows";
/**
* Read one environment variable by name, case-insensitively, ignoring blank
* values. Windows spells the same variable `ComSpec` and `comspec` depending on
* who wrote it (a launcher, a service, the user's own shell), and a plain
* object seam carries whatever spelling the caller built.
* @param env - the environment to read.
* @param name - the variable name, matched without regard to case.
* @returns the first non-blank value, or undefined.
*/
function envValue(env, name) {
	const wanted = name.toUpperCase();
	for (const [key, value] of Object.entries(env)) {
		if (typeof value !== "string" || value.trim() === "") continue;
		if (key.toUpperCase() === wanted) return value;
	}
}
/**
* Absolute path of the Windows command processor, resolved from an environment
* rather than from PATH.
*
* Every `.cmd` shim still has to be executed through cmd.exe, and a bare
* `cmd.exe` spawn resolves through the host PATH: a GUI-launched host whose PATH
* carries no `%SystemRoot%\system32` (a packaged Desktop launch, a service, a
* stripped environment) gets ENOENT for a name that is present on disk, and the
* whole feature fails with it (issue #1857). ComSpec is the variable Windows
* itself uses for this and names the real binary, so it is preferred; otherwise
* the system root is read from `SystemRoot` or `windir`, with the conventional
* `C:\Windows` as the last resort.
*
* Only the Windows branch needs it — a POSIX host spawns the CLI directly.
* @param env - the environment to resolve from.
* @returns the absolute cmd.exe path.
*/
function windowsCmdPath(env = process.env) {
	const comSpec = envValue(env, "ComSpec");
	if (comSpec !== void 0) return comSpec;
	const root = envValue(env, "SystemRoot") ?? envValue(env, "windir") ?? WINDOWS_ROOT_FALLBACK;
	return win32.join(root, "System32", "cmd.exe");
}
/** Build the exact cmd.exe command line required to execute a trusted .cmd shim. */
function windowsCmdShimArgs(binary, args) {
	const unsafe = /[&|<>"'`%!\n\r\0]/;
	if (/["%\n\r\0]/.test(binary) || args.some((arg) => unsafe.test(arg))) throw new Error("plugin-manager: unsafe Windows command argument");
	return [
		"/d",
		"/s",
		"/c",
		`""${binary}" ${args.map((arg) => `"${arg}"`).join(" ")}"`
	];
}
/**
* Prepend one directory to a child environment's PATH, collapsing every case
* variant of the key into one `PATH`. Windows exposes the variable as `Path`,
* and spreading `process.env` into a plain object preserves that spelling:
* assigning `env.PATH` beside it would leave two keys whose serialization
* drops the system directories (the desktop childEnv defect).
* @param env - the environment to copy.
* @param dir - directory to put first.
* @param platform - process platform (test seam).
* @returns a new environment with one normalized, prepended PATH.
*/
function withPrependedPath(env, dir, platform = process.platform) {
	const separator = platform === "win32" ? ";" : ":";
	const current = Object.keys(env).filter((key) => key.toUpperCase() === "PATH").map((key) => env[key]).find((value) => value !== void 0 && value !== "") ?? "";
	const next = {};
	for (const [key, value] of Object.entries(env)) if (key.toUpperCase() !== "PATH") next[key] = value;
	next.PATH = current === "" ? dir : `${dir}${separator}${current}`;
	return next;
}
/** The spawn failure recorded on a guarded child, read by {@link awaitChildExit}. */
const SPAWN_FAILURE = /* @__PURE__ */ new WeakMap();
/**
* Whether an emitted error is a spawn failure rather than a later lifecycle
* failure (a kill that did not land, a closed stdio pipe). Only a spawn failure
* means the child will never close on its own.
* @param error - the emitted error.
* @returns true when no process was ever created.
*/
function isSpawnFailure(error) {
	if (typeof error !== "object" || error === null) return false;
	const syscall = error.syscall;
	return typeof syscall === "string" && syscall.startsWith("spawn");
}
/**
* The operator-facing text of one spawn failure.
* @param error - the emitted error.
* @returns a readable one-line reason.
*/
function spawnFailureText(error) {
	return "plugin-manager: 无法启动子进程（" + (error instanceof Error ? error.message : String(error)) + "）";
}
/**
* Attach the error fallback every spawn outlet needs.
*
* A ChildProcess without an `error` listener turns a spawn failure into an
* unhandled `error` event, which is an uncaught exception: the failure of one
* CLI call took the whole dsh host process down with it. This records the
* reason and, when the child never closed, settles it as a failed exit so a
* caller that only waits for `close` neither hangs nor crashes (issue #1857).
* @param child - the spawned child.
* @returns the same child, guarded.
*/
function guardSpawnFailure(child) {
	let closed = false;
	child.on("close", () => {
		closed = true;
	});
	child.on("error", (error) => {
		if (!isSpawnFailure(error)) return;
		SPAWN_FAILURE.set(child, spawnFailureText(error));
		if (closed) return;
		closed = true;
		child.emit("close", -1, null);
	});
	return child;
}
/**
* Wait for a spawned child to close, settling on a spawn failure as well.
*
* The listener pair is attached to every child this package waits on, so the
* wait is safe for a child that arrived through a seam ({@link guardSpawnFailure}
* guards the real spawn outlets, an injected one may skip it).
* @param child - the spawned child.
* @returns the exit verdict.
*/
async function awaitChildExit(child) {
	return new Promise((resolve) => {
		let settled = false;
		const finish = (code) => {
			if (settled) return;
			settled = true;
			const spawnError = SPAWN_FAILURE.get(child);
			resolve(spawnError === void 0 ? { code } : {
				code,
				spawnError
			});
		};
		child.on("close", (code) => {
			finish(code);
		});
		child.on("error", () => {
			finish(-1);
		});
	});
}
/**
* Wait for one spawned CLI child, folding a spawn failure into its output.
*
* Every caller already reports a non-zero exit through the captured output, so
* a process that never started is reported the same readable way instead of as
* a silent failure or a hang.
* @param child - the spawned child.
* @param output - the bounded capture the failure text is appended to.
* @param timeoutMs - kill the child after this long; omitted for no deadline.
* @returns the exit code, or null when a signal ended the child.
*/
async function awaitCliExit(child, output, timeoutMs) {
	const timer = timeoutMs === void 0 ? void 0 : setTimeout(() => {
		child.kill();
	}, timeoutMs);
	try {
		const exit = await awaitChildExit(child);
		if (exit.spawnError !== void 0) capture(Buffer.from(exit.spawnError + "\n"), output);
		return exit.code;
	} finally {
		if (timer !== void 0) clearTimeout(timer);
	}
}
/**
* Spawn the dsh CLI with piped stdio and no shell parsing (see
* {@link dshSpawnCommand}).
*
* The CLI's own directory goes first on the child PATH: npm-global, homebrew and
* packaged layouts keep `node`, `pnpm` and `npx` beside the `dsh` shim, and a
* GUI-launched host carries none of them on its own PATH — the CLI forwards
* `dsh plugin` to pnpm, so without this the update would start and then fail on
* a missing pnpm instead. This mirrors the packaged Desktop launcher, which
* prepends its bundled runtime bin to the host it spawns.
*
* Every child leaves here guarded ({@link guardSpawnFailure}), so a spawn that
* fails settles as a non-zero exit instead of raising an unhandled error.
* @param binary - the resolved dsh CLI path.
* @param args - arguments after the interpreter/script prefix.
* @param env - the host environment.
* @returns the spawned child process.
*/
function spawnDsh(binary, args, env) {
	const { command, argsPrefix } = dshSpawnCommand(binary);
	const childEnv = withPrependedPath(env, (process.platform === "win32" ? win32 : posix).dirname(binary));
	if (process.platform === "win32" && command.toLowerCase().endsWith(".cmd")) return guardSpawnFailure(spawn(windowsCmdPath(env), windowsCmdShimArgs(command, args), {
		env: childEnv,
		windowsVerbatimArguments: true,
		stdio: [
			"ignore",
			"pipe",
			"pipe"
		]
	}));
	return guardSpawnFailure(spawn(command, [...argsPrefix, ...args], {
		env: command === process.execPath ? {
			...childEnv,
			ELECTRON_RUN_AS_NODE: "1"
		} : childEnv,
		stdio: [
			"ignore",
			"pipe",
			"pipe"
		]
	}));
}
/**
* Entry-id line of the official installer channels in the boot dump. A plain
* substring probe false-positives on any unrelated entry whose id, name, or
* config mentions the mark, so only a real `id:` row counts.
*/
const OFFICIAL_INSTALLER_PATTERN = /^\s*-?\s*id:\s*['"]?plugin-(?:installer|control)['"]?\s*$/m;
/**
* The entry ids of a composed profile dump (`dsh --profile <name>
* --dump-config`). The dump prints one YAML block per patch layer under a
* `# ==` header, with the composed entries as column-0 `- id:` items — an
* entry a profile patch overrides appears once, carrying the override's keys,
* so those lines are exactly the loader's own entry set. Nested config keeps
* its own `id` keys indented and is never mistaken for an entry.
* @param dump - the dump's captured text.
* @returns the composed entry ids, or undefined when the dump carried none.
*/
function composedEntryIdsOf(dump) {
	const ids = /* @__PURE__ */ new Set();
	for (const rawLine of dump.split("\n")) {
		const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
		const match = /^-[ \t]+id:[ \t]*(.+?)[ \t]*$/.exec(line);
		if (match === null) continue;
		const value = match[1];
		const unquoted = /^'(.*)'$/.exec(value)?.[1] ?? /^"(.*)"$/.exec(value)?.[1] ?? value;
		if (unquoted !== "") ids.add(unquoted);
	}
	return ids.size === 0 ? void 0 : ids;
}
/**
* Detect whether the official installer channels exist on this runtime by
* dumping the boot composition once: the npm-published web never contains
* `plugin-installer` entries, DSHCode and the checkout web do. The browser
* half reads the verdict from the `/mode` route so its channel probe never
* has to hit the missing official route (which 405s into the console).
* @param binary - dsh CLI path.
* @param profileName - boot profile name.
* @param env - process environment.
* @param spawnImpl - spawn seam (test seam).
* @returns true when the dump names the official installer channels.
*/
async function detectOfficialChannels(binary, profileName, env = process.env, spawnImpl = spawnDsh) {
	const output = createOutputCapture(MAX_OUTPUT_BYTES);
	const child = spawnImpl(binary, [
		"--profile",
		profileName,
		"--dump-config"
	], env);
	child.stdout?.on("data", (chunk) => {
		capture(chunk, output);
	});
	child.stderr?.on("data", (chunk) => {
		capture(chunk, output);
	});
	if (await awaitCliExit(child, output) !== 0) return false;
	return OFFICIAL_INSTALLER_PATTERN.test(output.read());
}
/**
* The official manager's own failure text for one run, or undefined when its
* verdict is not a failure. The manager resolves a failed run instead of
* rejecting it, so this is the only place its refusal can be read — the profile
* re-read afterwards can only say that nothing moved, never why.
* @param outcome - the resolved value of `installBundle` / `removeBundle`.
* @returns the failure text to report, or undefined for a run that did not fail.
*/
function nativeManagerFailure(outcome) {
	if (typeof outcome !== "object" || outcome === null) return void 0;
	const verdict = outcome;
	if (verdict.application === "cancelled") return "本次操作已取消（profile 未改动）";
	if (verdict.application !== "failed") return void 0;
	const failure = verdict.error;
	const diagnostic = typeof failure?.diagnostic === "string" ? failure.diagnostic.trim() : "";
	if (diagnostic !== "") return diagnostic;
	const incompatible = failure?.incompatible;
	if (Array.isArray(incompatible) && incompatible.length > 0) return incompatible.map((item) => `${item.name ?? "未知包"}@${item.version ?? "未知版本"} 与 dsh ${item.runtimeVersion ?? "当前版本"} 不兼容`).join("；");
	const code = failure?.code;
	return typeof code === "string" && code !== "" ? `官方插件管理器拒绝执行（${code}）` : "官方插件管理器报告失败";
}
/**
* The official manager's own refusal code for one run, or undefined when its
* verdict is not a failure. {@link nativeManagerFailure} renders the code for the
* person; this is the same verdict read for a decision, which is how the update
* path recognises the `already-installed` refusal it has to answer with a
* two-phase replacement.
* @param outcome - the resolved value of `installBundle` / `removeBundle`.
* @returns the manager's failure code, or undefined for a run that did not fail.
*/
function nativeManagerRefusalCode(outcome) {
	if (typeof outcome !== "object" || outcome === null) return void 0;
	const verdict = outcome;
	if (verdict.application !== "failed") return void 0;
	const code = verdict.error?.code;
	return typeof code === "string" && code !== "" ? code : void 0;
}
/**
* Whether the official manager's verdict says the run landed but this process
* does not hold it yet. The manager answers `application: 'restart-required'`
* when the profile moved while the running host still carries the old state;
* on a two-phase replacement the removal alone can produce it, because the
* replaced bundle's rows are already gone from the running fiber tree by the
* time the guard reports the removal applied (issue #1905).
*
* Read as a success that carries a fact, never as a failure: the version did
* land on disk, so turning it into an error would send the caller into a
* rollback the profile does not need and stop a batch update on its first item.
* @param outcome - the resolved value of `installBundle` / `removeBundle`.
* @returns true when the run landed and a restart is what loads it.
*/
function nativeManagerRestartRequired(outcome) {
	if (typeof outcome !== "object" || outcome === null) return false;
	return outcome.application === "restart-required";
}
/** The phase an update ended on, named for the person reading the failure. */
const NATIVE_UPDATE_STEP_LABELS = {
	check: "检查新版本时被拒",
	remove: "移除已安装版本时被拒",
	install: "安装新版本时失败"
};
/**
* What one official `updateBundle` run reported as its failure, or undefined
* when the target landed.
*
* The verdict of the phase that ended the run is the only place the reason
* lives — the manager folds a refused run into the resolved value instead of
* rejecting it — so the phase is named beside the manager's own words: a
* refusal to remove is a different fact from a refusal to install.
* @param outcome - the resolved value of `updateBundle`.
* @returns the failure text to report, or undefined for a run that landed.
*/
function nativeUpdateFailure(outcome) {
	if (typeof outcome !== "object" || outcome === null) return void 0;
	const value = outcome;
	const failure = nativeManagerFailure(value.result);
	if (failure === void 0) return void 0;
	return `${NATIVE_UPDATE_STEP_LABELS[value.step ?? ""] ?? "更新未完成"}（${failure}）`;
}
/**
* The official manager's refusal code for one update, or undefined when the
* target landed. {@link nativeUpdateFailure} renders that verdict for the
* person; this is the same verdict read for a decision, which is how the update
* path recognises a `bundle-in-use` removal it answers with one retry.
* @param outcome - the resolved value of `updateBundle`.
*/
function nativeUpdateRefusalCode(outcome) {
	if (typeof outcome !== "object" || outcome === null) return void 0;
	return nativeManagerRefusalCode(outcome.result);
}
/**
* Whether one update landed on disk but is not loaded in this process: the
* phase that ended it answered `application: 'restart-required'`.
* @param outcome - the resolved value of `updateBundle`.
*/
function nativeUpdateRestartRequired(outcome) {
	if (typeof outcome !== "object" || outcome === null) return false;
	return nativeManagerRestartRequired(outcome.result);
}
/**
* How a failed update left the version it removed, as a clause appended to the
* failure: the official manager reinstalls that version itself, so the report
* says whether the plugin is back or the person has to reinstall it by hand.
* @param outcome - the resolved value of `updateBundle`.
* @returns the clause, or an empty string when no reinstallation ran.
*/
function nativeUpdateRestoreNote(outcome) {
	if (typeof outcome !== "object" || outcome === null) return "";
	const value = outcome;
	if (value.restore === void 0) return "";
	const from = typeof value.from === "string" && value.from !== "" ? value.from : "更新前的版本";
	const failure = nativeManagerFailure(value.restore);
	return failure === void 0 ? `；已装回 ${from}` : `；装回 ${from} 也失败：${failure}，请手动重新安装`;
}
/** The gateway: serializes CLI operations through one job table and one mutation queue. */
var CliGateway = class {
	facts;
	env;
	deps;
	jobs = /* @__PURE__ */ new Map();
	/** Settlement order of finished jobs: the eviction ring keeps the newest {@link MAX_FINISHED_JOBS}. */
	finishedOrder = [];
	counter = 0;
	/** Mutation queue: two CLI runs must never interleave their before/after captures. */
	queue = Promise.resolve();
	/**
	* @param facts - resolved profile locations.
	* @param env - process environment.
	* @param deps - spawn/binary seams (tests only; production uses the real CLI).
	*/
	constructor(facts, env = process.env, deps = {}) {
		this.facts = facts;
		this.env = env;
		this.deps = deps;
	}
	/**
	* Run one profile mutation after every mutation already queued. The returned
	* promise keeps the task's own result or rejection, while the queue tail is
	* always recovered so one failed write cannot block later work. Routes that
	* edit profile files directly must use this seam so they cannot overlap the
	* CLI install/remove writer.
	*/
	withMutationLock(task) {
		const result = this.queue.then(task);
		this.queue = result.then(() => void 0, () => void 0);
		return result;
	}
	/** Chain one fire-and-forget CLI mutation onto the shared queue. */
	enqueue(task) {
		this.withMutationLock(task).catch(() => {});
	}
	/** Register a settled job and evict the oldest finished one beyond the ring cap. */
	retainFinished(jobId) {
		this.finishedOrder.push(jobId);
		while (this.finishedOrder.length > MAX_FINISHED_JOBS) {
			const evicted = this.finishedOrder.shift();
			if (evicted !== void 0) this.jobs.delete(evicted);
		}
	}
	/** The dsh CLI path, through the test seam when present. */
	binary() {
		return this.deps.findBinary !== void 0 ? this.deps.findBinary(this.env) : findDshBinary(this.env);
	}
	/**
	* The official in-process manager to write through, or undefined when the CLI
	* is the writer. Only an application-owned profile (a packaged Desktop launch)
	* takes this path: there the CLI refuses the profile outright, while the
	* official manager — which the launcher configures with its bundled
	* package-manager invocation — owns the same files this gateway reads. On
	* every other runtime the CLI stays the single writer, exactly as before.
	* @returns the manager, or undefined when the CLI should run.
	*/
	nativeManager() {
		if (this.facts.desktop !== true) return void 0;
		return this.deps.nativeManager?.();
	}
	/**
	* Whether this gateway will write through the official in-process manager
	* instead of the CLI (an application-owned profile, see
	* {@link nativeManager}). The HTTP layer reads it so its CLI-availability
	* guard never rejects a job the CLI is not going to run.
	* @returns true when the native writer serves installs, updates and removals.
	*/
	usesNativeWriter() {
		return this.nativeManager() !== void 0;
	}
	/** Run one CLI command to completion and return the bounded output. */
	async runCli(binary, args, timeoutMs) {
		const output = createOutputCapture(MAX_OUTPUT_BYTES);
		const child = this.spawnCli(binary, args);
		child.stdout?.on("data", (chunk) => {
			capture(chunk, output);
		});
		child.stderr?.on("data", (chunk) => {
			capture(chunk, output);
		});
		return {
			code: await awaitCliExit(child, output, timeoutMs),
			output: output.read().trim()
		};
	}
	/** Full package spec used when restoring a legacy dependency. */
	restoreSpec(name, spec) {
		if (/^(?:link:|file:|git:|git\+|github:|https?:\/\/|npm:)/.test(spec)) return spec;
		if (spec === "") return name;
		return `${name}@${spec}`;
	}
	/** Execute the legacy aggregate migration and settle the job. */
	async runMigration(job) {
		const binary = this.binary();
		if (binary === null) {
			job.phase = "error";
			job.error = "plugin-manager: dsh CLI not found on PATH";
			return;
		}
		const sourceId = job.sourceId;
		const targetId = job.targetId;
		const targetVersion = job.targetVersion;
		const targetSpec = job.targetSpec;
		if (sourceId === void 0 || targetId === void 0 || targetVersion === void 0 || targetSpec === void 0) {
			job.phase = "error";
			job.error = "plugin-manager: migration job is missing source/target identity";
			return;
		}
		const before = await this.capture();
		if (!before.dependencies.includes(sourceId)) {
			job.phase = "error";
			job.error = `plugin-manager: legacy aggregate ${sourceId} is not installed`;
			return;
		}
		const oldSpec = (await readProfileManifest(this.facts.packageJsonPath)).dependencies[sourceId] ?? "";
		const oldIndex = before.bundles.indexOf(sourceId);
		const targetPreviouslyInstalled = before.dependencies.includes(targetId);
		const remove = await this.runCli(binary, [
			"plugin",
			"--profile",
			this.facts.profileName,
			"remove",
			sourceId
		], REMOVE_TIMEOUT_MS);
		if (remove.code !== 0) {
			job.phase = "error";
			job.error = remove.output === "" ? `plugin-manager: dsh plugin remove ${sourceId} failed with code ${String(remove.code)}` : remove.output;
			return;
		}
		let after = await this.capture();
		if (after.dependencies.includes(sourceId)) {
			job.phase = "error";
			job.error = `plugin-manager: dsh plugin remove 报告成功，但 ${sourceId} 仍在 profile 中`;
			return;
		}
		const targetIsLocal = /^(?:link:|file:)/.test(targetSpec);
		const shouldAddTarget = targetPreviouslyInstalled ? !targetIsLocal : !after.dependencies.includes(targetId);
		let tolerated;
		if (shouldAddTarget) {
			const add = await this.runCli(binary, [
				"plugin",
				"--profile",
				this.facts.profileName,
				"add",
				targetSpec
			], ADD_TIMEOUT_MS);
			if (add.code !== 0 && reportsIgnoredBuilds(add.output)) tolerated = {
				code: add.code,
				output: add.output
			};
			if (add.code !== 0 && tolerated === void 0) {
				if (await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled)) job.error = `plugin-manager: 迁移安装 ${targetSpec} 失败${add.output === "" ? "" : `：\n${add.output}`}`;
				return;
			}
			after = await this.capture();
		}
		if (!after.dependencies.includes(targetId)) {
			if (await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled)) job.error = tolerated === void 0 ? `plugin-manager: dsh plugin add 报告成功，但 ${targetId} 未出现在 profile 中` : `plugin-manager: 迁移安装 ${targetSpec} 失败${tolerated.output === "" ? "" : `：\n${tolerated.output}`}`;
			return;
		}
		if (shouldAddTarget && await this.bundleSelectionMissing(targetId, after.bundles, !targetPreviouslyInstalled || before.bundles.includes(targetId))) {
			if (await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled)) job.error = this.halfMountError(targetId, "迁移安装只写入了依赖，", tolerated);
			return;
		}
		const stripped = await this.stripDuplicateMounts(job, before, after);
		if (stripped === void 0) {
			await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled);
			return;
		}
		if (stripped.length > 0) {
			job.notices = stripped.map((name) => ({
				id: name,
				name,
				from: "enabled",
				to: "uninstalled"
			}));
			after = await this.capture();
		}
		if (oldIndex >= 0) await reorderProfileBundle(this.facts.packageJsonPath, targetId, oldIndex);
		after = await this.capture();
		const verify = await this.runCli(binary, [
			"--profile",
			this.facts.profileName,
			"--dump-config"
		], 9e4);
		if (verify.code !== 0) {
			if (await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled)) job.error = `plugin-manager: 迁移后的启动预检失败${verify.output === "" ? "" : `：\n${verify.output}`}`;
			return;
		}
		if (await this.pruneOrphanOverrides(job, verify.output) === void 0) return;
		const manifest = await readProfileManifest(this.facts.packageJsonPath);
		const updated = await buildPluginRow(this.facts, targetId, manifest.dependencies[targetId] ?? targetSpec, after.layer.rows);
		if (!/^(?:link:|file:)/.test(targetSpec) && updated.version !== targetVersion) {
			if (await this.rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled)) job.error = `plugin-manager: 迁移后 ${targetId} 版本为 ${updated.version}，预期 ${targetVersion}`;
			return;
		}
		job.plugin = updated;
		job.conflicts = significantChanges(diffLayer(before.layer, after.layer)).map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
		if (tolerated !== void 0) this.recordToleratedExit(job, tolerated);
		job.phase = "done";
	}
	/**
	* Restore the original legacy package after a failed migration.
	*
	* The forward migration removed the legacy package first, so the way back is
	* a remove-then-add in the other direction — and each half has to be read, not
	* assumed. A removal that does not take the new aggregate back out leaves the
	* profile carrying it with the legacy package gone, and re-adding the legacy
	* package on top of it is exactly the dual-mount shape this path exists to
	* avoid: both bundles declare the same row ids, the loader mounts one of them
	* without a word, and the next update resolves against a profile that no
	* longer describes itself. Such a rollback is reported as incomplete
	* ({@link incompleteRollback}) instead of claimed as done.
	* @returns true when the rollback finished — the legacy package is back, or
	*   the profile deliberately keeps the single current aggregate — and false
	*   when it could not run or could not finish, in which case `job.error`
	*   already carries the report and the caller must not replace it with its
	*   own reason.
	*/
	async rollbackMigration(job, sourceId, targetId, oldSpec, oldIndex, targetPreviouslyInstalled) {
		const binary = this.binary();
		if (binary === null) {
			job.phase = "error";
			job.error = "plugin-manager: 迁移失败且无法回滚：dsh CLI not found on PATH";
			return false;
		}
		const current = await this.capture();
		const restoreOld = this.restoreSpec(sourceId, oldSpec);
		if (!targetPreviouslyInstalled && current.dependencies.includes(targetId)) {
			const removed = await this.runCli(binary, [
				"plugin",
				"--profile",
				this.facts.profileName,
				"remove",
				targetId
			], REMOVE_TIMEOUT_MS);
			if (removed.code !== 0) {
				job.phase = "error";
				job.error = this.incompleteRollback(targetId, restoreOld, `dsh plugin remove ${targetId} 失败（退出码 ${String(removed.code)}）${removed.output === "" ? "" : `：\n${removed.output}`}`);
				return false;
			}
		}
		if (targetPreviouslyInstalled) {
			job.phase = "error";
			job.error = "plugin-manager: 聚合包迁移失败，已保留当前聚合包并移除旧包";
			return true;
		}
		const restored = await this.runCli(binary, [
			"plugin",
			"--profile",
			this.facts.profileName,
			"add",
			restoreOld
		], ADD_TIMEOUT_MS);
		if (restored.code !== 0) {
			job.phase = "error";
			job.error = `plugin-manager: 迁移失败且回滚到 ${restoreOld} 失败${restored.output === "" ? "" : `：\n${restored.output}`}`;
			return false;
		}
		if (oldIndex >= 0) await reorderProfileBundle(this.facts.packageJsonPath, sourceId, oldIndex).catch(() => void 0);
		job.phase = "error";
		job.error = "plugin-manager: 聚合包迁移失败，已回滚到旧包";
		return true;
	}
	/**
	* The report for a rollback that could not take the new aggregate back out.
	*
	* The profile is left carrying the new package with the legacy one gone,
	* which is neither the migration nor a rollback, and it is not a state the
	* legacy package may be re-added into: both bundles declare the same row ids,
	* so keeping one of them is the only safe outcome. The message therefore says
	* what actually happened, never claims a rollback that did not run, and names
	* the two commands that carry it out by hand.
	* @param targetId - the new aggregate this migration installed.
	* @param restoreOld - the exact spec that reinstalls the legacy package.
	* @param reason - the CLI's own words, or the exit it reported.
	* @returns the job error text.
	*/
	incompleteRollback(targetId, restoreOld, reason) {
		return [
			`plugin-manager: 迁移失败且回滚未完成：需手工 remove ${targetId}`,
			`请执行：dsh plugin --profile ${this.facts.profileName} remove ${targetId}`,
			`如需恢复旧包，再执行：dsh plugin --profile ${this.facts.profileName} add ${restoreOld}`,
			`原因：${reason}`
		].join("\n");
	}
	/** Spawn the CLI, through the test seam when present. */
	spawnCli(binary, args) {
		return (this.deps.spawnImpl ?? spawnDsh)(binary, args, this.env);
	}
	/**
	* Start an install; the caller polls {@link status}. An application-owned
	* profile runs it through the official in-process manager instead of the CLI
	* (see {@link nativeManager}), exactly like {@link update}; the job table,
	* polling contract and profile verification are identical either way.
	*/
	install(spec) {
		const job = {
			id: `job-${++this.counter}`,
			action: "install",
			spec,
			phase: "running"
		};
		this.jobs.set(job.id, job);
		const unsafe = unsafeSpecReason(spec);
		if (unsafe !== void 0) {
			job.phase = "error";
			job.error = unsafe;
			this.retainFinished(job.id);
			return { jobId: job.id };
		}
		const native = this.nativeManager();
		if (native !== void 0) {
			this.enqueueNativeInstall(job, native);
			return { jobId: job.id };
		}
		this.enqueue(() => this.run(job, [
			"plugin",
			"--profile",
			this.facts.profileName,
			"add",
			spec
		], ADD_TIMEOUT_MS));
		return { jobId: job.id };
	}
	/**
	* Start an in-place npm update; the caller polls {@link status}. An
	* application-owned profile runs it through the official in-process manager
	* instead of the CLI (see {@link nativeManager}), and the job/status/polling
	* contract the browser half drives is identical either way.
	*/
	update(id, version) {
		const job = this.newUpdateJob(id, version);
		this.jobs.set(job.id, job);
		const unsafe = unsafeSpecReason(job.spec);
		if (unsafe !== void 0) {
			job.phase = "error";
			job.error = unsafe;
			this.retainFinished(job.id);
			return { jobId: job.id };
		}
		this.enqueue(() => this.settleUpdateJob(job));
		return { jobId: job.id };
	}
	/**
	* One update job, registered but not yet queued.
	*
	* Both the single-plugin update and the batch runner settle this same shape,
	* so a batch row is applied by exactly the code an update from the plugin's
	* own page runs: the official in-process manager on an application-owned
	* profile, the CLI everywhere else.
	* @param id - installed package name.
	* @param version - the exact version the update must land on.
	*/
	newUpdateJob(id, version) {
		return {
			id: `job-${++this.counter}`,
			action: "update",
			spec: `${id}@${version}`,
			targetId: id,
			targetVersion: version,
			phase: "running"
		};
	}
	/**
	* Apply a whole batch of updates in one run.
	*
	* The official manager only replaces one bundle at a time (`updateBundle`), and
	* the CLI only adds one spec at a time, so a batch is this host's sequence over
	* that single-plugin primitive rather than a second writer: one job, one
	* mutation-lock slot, one poll. Rows are applied in the order given, and a row
	* that cannot be applied — refused by the route's own gate before the run, or
	* by the writer during it — is recorded and skipped instead of ending the run,
	* because every managed writer below is atomic per plugin.
	*
	* The batch job settles `done` once the last row is answered: the rows carry
	* the failures, and a run that failed every row is not a failed job but a job
	* whose every row failed, which is what the caller renders.
	* @param entries - the rows to apply, in order, each already resolved to the
	* version it must land on or to the reason it was refused.
	*/
	updateAll(entries) {
		const job = {
			id: `job-${++this.counter}`,
			action: "update-all",
			spec: "",
			phase: "running",
			results: entries.map((entry) => {
				if (entry.kind === "refused") return {
					id: entry.id,
					phase: "error",
					error: entry.error
				};
				const unsafe = entry.kind === "migrate" ? unsafeSpecReason(entry.id) ?? unsafeSpecReason(entry.targetId) ?? unsafeSpecReason(entry.targetSpec) : unsafeSpecReason(`${entry.id}@${entry.version}`);
				if (unsafe !== void 0) return {
					id: entry.id,
					phase: "error",
					error: unsafe
				};
				const targetVersion = entry.kind === "migrate" ? entry.targetVersion : entry.version;
				return {
					id: entry.id,
					targetVersion,
					phase: "pending"
				};
			})
		};
		this.jobs.set(job.id, job);
		this.enqueue(async () => {
			const native = this.nativeManager();
			const results = job.results ?? [];
			for (const [index, entry] of entries.entries()) {
				const row = results[index];
				if (row === void 0 || row.phase === "error" || entry.kind === "refused") continue;
				job.current = entry.id;
				row.phase = "running";
				const child = entry.kind === "migrate" ? this.newMigrationJob(entry.id, entry.targetId, entry.targetVersion, entry.targetSpec) : this.newUpdateJob(entry.id, entry.version);
				this.jobs.set(child.id, child);
				if (entry.kind === "migrate") await this.settleMigrationJob(child);
				else await this.settleUpdateJob(child, native);
				if (child.phase === "done") {
					row.phase = "done";
					row.landed = child.plugin?.version ?? (entry.kind === "migrate" ? entry.targetVersion : entry.version);
					if (child.restartRequired !== void 0 && child.restartRequired.length > 0) row.restartRequired = true;
				} else {
					row.phase = "error";
					row.error = child.error ?? "plugin-manager: 更新失败";
				}
			}
			job.current = void 0;
			job.phase = "done";
			this.retainFinished(job.id);
		});
		return { jobId: job.id };
	}
	/**
	* Run one update job to settlement through whichever writer owns this profile.
	*
	* An application-owned profile takes the official in-process manager, which is
	* the only writer the CLI accepts there; every other runtime keeps the CLI,
	* whose reconciliation guards this gateway compensates for (see {@link runInner}).
	* @param job - the update job being settled.
	* @param native - the official manager, or undefined when the CLI is the writer.
	*/
	async settleUpdateJob(job, native = this.nativeManager()) {
		try {
			if (native !== void 0) await this.runNativeUpdate(job, native);
			else await this.runInner(job, [
				"plugin",
				"--profile",
				this.facts.profileName,
				"add",
				job.spec
			], ADD_TIMEOUT_MS);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			job.phase = "error";
			job.error = native !== void 0 ? `plugin-manager: 官方插件管理器更新失败：${reason}` : `plugin-manager: unexpected gateway failure: ${reason}`;
		}
		this.retainFinished(job.id);
	}
	/** Start an install through the official in-process manager. */
	enqueueNativeInstall(job, native) {
		this.enqueue(async () => {
			try {
				await this.runNativeInstall(job, native);
			} catch (error) {
				job.phase = "error";
				job.error = `plugin-manager: 官方插件管理器安装失败：${error instanceof Error ? error.message : String(error)}`;
			}
			this.retainFinished(job.id);
		});
	}
	/**
	* Run one install through the official in-process manager (an
	* application-owned profile, where the CLI refuses to write). The manager
	* resolves the registry, runs pnpm with the launcher's bundled toolchain and
	* applies the bundle, then this reads the profile the same way the CLI path
	* does: the install is only `done` once the profile carries a dependency it
	* did not carry before, so a green manager call that added nothing is still
	* reported as a failure. Its resolved verdict is read first
	* ({@link nativeManagerFailure}): the manager folds a refused run into that
	* value instead of rejecting, and only the verdict names the reason. The
	* CLI-specific guards are deliberately absent — the official manager
	* validates and applies the bundle itself, exactly as it does for the
	* official Plugins page.
	* @param job - the install job being settled.
	* @param native - the official manager.
	*/
	async runNativeInstall(job, native) {
		const before = await this.capture();
		const refusal = nativeManagerFailure(await native.installBundle(job.spec, {
			enabled: true,
			requestId: job.id
		}));
		if (refusal !== void 0) {
			job.phase = "error";
			job.error = `plugin-manager: 官方插件管理器安装失败：${refusal}`;
			return;
		}
		const after = await this.capture();
		const name = this.newDependency(before, after);
		if (name === void 0) {
			job.phase = "error";
			job.error = "plugin-manager: 官方插件管理器报告成功，但 profile 未新增任何依赖（安装未生效）";
			return;
		}
		const manifest = await readProfileManifest(this.facts.packageJsonPath);
		job.plugin = await buildPluginRow(this.facts, name, manifest.dependencies[name] ?? job.spec, after.layer.rows);
		job.conflicts = significantChanges(diffLayer(before.layer, after.layer)).map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
		job.phase = "done";
	}
	/**
	* Run one update through the official in-process manager (an application-owned
	* profile, where the CLI refuses to write).
	*
	* Since 0.2.2-rc.1 the manager owns the whole replacement: `updateBundle` checks
	* the target on the registry first (it must exist, declare a bundle and accept
	* the running DSH version), removes the installed version while the host mounts
	* `hmr`, installs the target with the selection it found, and reinstalls the
	* version it removed when that installation fails or is cancelled. This path
	* therefore no longer sequences those phases itself, and no longer has to
	* recognise the `already-installed` guard that made an in-place install
	* impossible. It adds only the two facts the official call does not cover:
	*
	* - **The bundle keeps its layer index.** The official removal drops the name
	*   from `dsh.profile.bundles` and the reinstall appends it, and that array is
	*   the layer order the loader applies patches in, so a batch would drift every
	*   row's inheritance ({@link restoreBundleIndex} puts the name back).
	* - **A `bundle-in-use` refusal is answered once, not repeated** (issue #1905):
	*   the official guard deselects the bundle and reloads before it judges whether
	*   the rows still run, so the retry reads the state that reload left on disk
	*   ({@link applyNativeUpdate}). A second refusal is final and names the restart.
	*
	* The verdict is read first ({@link nativeUpdateFailure}): a refused run
	* resolves instead of rejecting, and only that verdict carries the reason — the
	* profile re-read can only show that the version did not move. The version
	* verification below is unchanged, so a green run that landed nothing is still
	* reported as 更新未生效.
	* @param job - the update job being settled.
	* @param native - the official manager.
	*/
	async runNativeUpdate(job, native) {
		const targetId = job.targetId;
		const targetVersion = job.targetVersion;
		if (targetId === void 0 || targetVersion === void 0) {
			job.phase = "error";
			job.error = "plugin-manager: update job is missing the target id or version";
			return;
		}
		const updateBundle = native.updateBundle?.bind(native);
		if (updateBundle === void 0) {
			job.phase = "error";
			job.error = `plugin-manager: 官方插件管理器没有提供 updateBundle（需要 DSH >= 0.2.2-rc.1），无法在该 profile 上更新 ${targetId}`;
			return;
		}
		const before = await this.capture();
		const previousSpec = (await readProfileManifest(this.facts.packageJsonPath)).dependencies[targetId];
		const index = await this.bundleIndexOf(targetId);
		const attempt = await this.applyNativeUpdate(updateBundle, targetId, targetVersion, job.id);
		const refusal = nativeUpdateFailure(attempt.outcome);
		if (refusal !== void 0) {
			if (await this.bundleSelectionLost(targetId)) await this.restoreBundleSelection(native, targetId);
			job.phase = "error";
			job.error = `plugin-manager: 官方插件管理器更新失败：${refusal}${attempt.remedy}${nativeUpdateRestoreNote(attempt.outcome)}`;
			return;
		}
		const after = await this.capture();
		if (!after.dependencies.includes(targetId)) {
			job.phase = "error";
			job.error = "plugin-manager: 官方插件管理器报告成功，但目标插件未保留在 profile 中（更新未生效）";
			return;
		}
		const manifest = await readProfileManifest(this.facts.packageJsonPath);
		const updated = await buildPluginRow(this.facts, targetId, manifest.dependencies[targetId] ?? job.spec, after.layer.rows);
		if (updated.version !== targetVersion) {
			job.phase = "error";
			job.error = `plugin-manager: 官方插件管理器报告成功，但 ${targetId} 仍为 ${updated.version}，预期 ${targetVersion}（更新未生效）`;
			return;
		}
		if (nativeUpdateRestartRequired(attempt.outcome)) job.restartRequired = [targetId];
		if (previousSpec !== void 0) await this.restoreBundleIndex(targetId, previousSpec, index);
		if (await this.pruneOrphanOverrides(job) === void 0) return;
		job.plugin = updated;
		job.conflicts = significantChanges(diffLayer(before.layer, after.layer)).map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
		job.phase = "done";
	}
	/**
	* Run one official update, answering its `bundle-in-use` removal refusal once.
	*
	* The official guard deselects the bundle, reloads the profile and only then
	* checks whether the bundle's rows still hold a running fiber. A refusal is
	* therefore answered against the state that reload left on disk, which covers a
	* real occupant the reload cleared. It does not cover a reload that rebuilds
	* the very rows it just unloaded — the fresh fiber matches the guard again — so
	* the retry is worth exactly one call and never a loop, and a second refusal is
	* returned with the restart the person has to do.
	* @param updateBundle - the official manager's update primitive.
	* @param targetId - the installed bundle being replaced.
	* @param targetVersion - the exact version the update must land on.
	* @param requestId - the job id the run's progress and logs are tracked under.
	* @returns the manager's verdict for the run that decided the outcome, plus the
	* remedy text a refusal a retry could not clear needs.
	*/
	async applyNativeUpdate(updateBundle, targetId, targetVersion, requestId) {
		const first = await updateBundle(targetId, targetVersion, { requestId });
		if (nativeUpdateRefusalCode(first) !== "bundle-in-use") return {
			outcome: first,
			remedy: ""
		};
		const second = await updateBundle(targetId, targetVersion, { requestId });
		if (nativeUpdateRefusalCode(second) !== "bundle-in-use") return {
			outcome: second,
			remedy: ""
		};
		return {
			outcome: second,
			remedy: "；该插件仍由当前 DSH 进程加载，重启 DSH 后再执行本次更新即可"
		};
	}
	/**
	* Where a bundle sits in the layer order, read before the removal drops it.
	* @param name - the installed bundle name.
	* @returns the index in `dsh.profile.bundles`, or undefined when the profile
	* does not list it (nothing to restore in that case).
	*/
	async bundleIndexOf(name) {
		try {
			const index = (await readProfileManifest(this.facts.packageJsonPath)).bundles.indexOf(name);
			return index < 0 ? void 0 : index;
		} catch {
			return;
		}
	}
	/**
	* Put a replaced bundle back at the layer index it had before the removal.
	*
	* The loader applies one patch layer per entry of `dsh.profile.bundles`, in
	* that order, so the index is behavior: a bundle that is removed and
	* reinstalled without this lands behind every bundle that followed it, and
	* whole rows start inheriting from a layer that used to come first. The write
	* is the manifest's own backup + tmp + rename path, and nothing is written
	* when the profile already lists the bundle where it belongs.
	* @param name - the reinstalled bundle.
	* @param spec - the dependency spec the reinstall recorded (unused when the bundle is absent).
	* @param index - the position captured before the removal.
	*/
	async restoreBundleIndex(name, spec, index) {
		if (index === void 0) return;
		try {
			const manifest = await readProfileManifest(this.facts.packageJsonPath);
			if (!Object.hasOwn(manifest.dependencies, name)) return;
			if (manifest.bundles.indexOf(name) === index) return;
			await reorderProfileBundle(this.facts.packageJsonPath, name, index);
		} catch (error) {
			console.warn(`[plugin-manager] 未能恢复 ${name} 的 bundle 顺序（${spec}）：${error instanceof Error ? error.message : String(error)}`);
		}
	}
	/** Whether a bundle is still an installed dependency but no longer selected. */
	async bundleSelectionLost(name) {
		try {
			const manifest = await readProfileManifest(this.facts.packageJsonPath);
			return Object.hasOwn(manifest.dependencies, name) && !manifest.bundles.includes(name);
		} catch {
			return false;
		}
	}
	/** Put a selection back after a refused removal, so the profile is as it was found. */
	async restoreBundleSelection(native, name) {
		if (native.setBundleEnabled === void 0) return;
		try {
			await native.setBundleEnabled(name, true);
		} catch (error) {
			console.warn(`[plugin-manager] 未能恢复 ${name} 的 bundle 启用状态：${error instanceof Error ? error.message : String(error)}`);
		}
	}
	/** Start a deterministic legacy aggregate migration. */
	migrate(sourceId, targetId, targetVersion, targetSpec) {
		const job = this.newMigrationJob(sourceId, targetId, targetVersion, targetSpec);
		this.jobs.set(job.id, job);
		const unsafe = unsafeSpecReason(sourceId) ?? unsafeSpecReason(targetId) ?? unsafeSpecReason(targetSpec);
		if (unsafe !== void 0) {
			job.phase = "error";
			job.error = unsafe;
			this.retainFinished(job.id);
			return { jobId: job.id };
		}
		this.enqueue(() => this.settleMigrationJob(job));
		return { jobId: job.id };
	}
	/** One legacy aggregate migration job, registered but not yet queued. */
	newMigrationJob(sourceId, targetId, targetVersion, targetSpec) {
		return {
			id: `job-${++this.counter}`,
			action: "migrate",
			spec: targetSpec,
			sourceId,
			targetId,
			targetVersion,
			targetSpec,
			phase: "running"
		};
	}
	/**
	* Run one migration job to settlement; an unexpected failure settles the job
	* as an error without overwriting a verdict the run already recorded.
	* @param job - the migration job being settled.
	*/
	async settleMigrationJob(job) {
		try {
			await this.runMigration(job);
		} catch (error) {
			if (job.phase !== "error") {
				job.phase = "error";
				job.error = `plugin-manager: unexpected migration failure: ${error instanceof Error ? error.message : String(error)}`;
			}
		}
		this.retainFinished(job.id);
	}
	/**
	* Start a removal; the caller polls {@link status}. An application-owned
	* profile removes through the official in-process manager, the same writer
	* the install and update paths use there (the CLI refuses that profile).
	*/
	remove(id) {
		const job = {
			id: `job-${++this.counter}`,
			action: "remove",
			spec: id,
			phase: "running"
		};
		this.jobs.set(job.id, job);
		const unsafe = unsafeSpecReason(id);
		if (unsafe !== void 0) {
			job.phase = "error";
			job.error = unsafe;
			this.retainFinished(job.id);
			return { jobId: job.id };
		}
		const native = this.nativeManager();
		if (native !== void 0) {
			this.enqueueNativeRemove(job, native);
			return { jobId: job.id };
		}
		this.enqueue(() => this.run(job, [
			"plugin",
			"--profile",
			this.facts.profileName,
			"remove",
			id
		], REMOVE_TIMEOUT_MS));
		return { jobId: job.id };
	}
	/** Start a removal through the official in-process manager. */
	enqueueNativeRemove(job, native) {
		this.enqueue(async () => {
			try {
				await this.runNativeRemove(job, native);
			} catch (error) {
				job.phase = "error";
				job.error = `plugin-manager: 官方插件管理器卸载失败：${error instanceof Error ? error.message : String(error)}`;
			}
			this.retainFinished(job.id);
		});
	}
	/**
	* Run one removal through the official in-process manager (an
	* application-owned profile, where the CLI refuses to write). The removal is
	* only `done` once a dependency the profile carried before is gone, exactly
	* the verification the CLI path performs. Its resolved verdict is read first
	* ({@link nativeManagerFailure}): a refused removal resolves with
	* `application: 'failed'` rather than rejecting.
	* @param job - the removal job being settled.
	* @param native - the official manager.
	*/
	async runNativeRemove(job, native) {
		const before = await this.capture();
		const refusal = nativeManagerFailure(await native.removeBundle(job.spec));
		if (refusal !== void 0) {
			job.phase = "error";
			job.error = `plugin-manager: 官方插件管理器卸载失败：${refusal}`;
			return;
		}
		const after = await this.capture();
		if (before.dependencies.find((candidate) => !after.dependencies.includes(candidate)) === void 0) {
			job.phase = "error";
			job.error = "plugin-manager: 官方插件管理器报告成功，但依赖仍在 profile 中（卸载未生效）";
			return;
		}
		job.plugin = await this.rowFor("remove", job.spec, before, after);
		job.conflicts = significantChanges(diffLayer(before.layer, after.layer)).map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
		job.phase = "done";
	}
	/**
	* Read one job's current state (a shallow copy). Finished jobs beyond the
	* ring cap are evicted and read as not-found, the same as an id that never
	* existed.
	*/
	status(jobId) {
		const job = this.jobs.get(jobId);
		if (job === void 0) return void 0;
		return {
			...job,
			conflicts: job.conflicts === void 0 ? void 0 : [...job.conflicts],
			notices: job.notices === void 0 ? void 0 : [...job.notices],
			restartRequired: job.restartRequired === void 0 ? void 0 : [...job.restartRequired],
			warnings: job.warnings === void 0 ? void 0 : [...job.warnings],
			results: job.results === void 0 ? void 0 : job.results.map((row) => ({ ...row }))
		};
	}
	/**
	* Whether this gateway's own record says the last in-place update of one
	* plugin at one version never settled.
	*
	* The update path writes the profile before it verifies it: the CLI puts the
	* target version on disk, and the boot preflight (`--dump-config`, see
	* {@link verifyBoot}) then decides whether the run is reported as landed. A
	* preflight failure the plugin is not implicated in settles the job as an
	* error with the new version already installed, which leaves the profile at
	* the target version while the update itself failed. That state cannot be
	* reached again through the update action — the row already carries the
	* latest version, so the route answers 409 "already at <version>" and the
	* only way out is a reinstall run by hand. This is the fact that lets that
	* route tell the state apart from a plugin that is genuinely up to date,
	* which must keep its 409.
	*
	* Only the most recent update of the plugin counts. A settled run — a later
	* success, or a run that landed nothing and rolled back — is the plugin's
	* current standing, whatever an older failed attempt said, so the scan starts
	* at the newest settled job and stops at the first one that is this plugin's
	* update. Jobs this gateway no longer holds (the ring cap, a restart) are
	* unknown rather than failed, and answer false.
	* @param id - the installed package name.
	* @param version - the version the profile currently carries.
	* @returns true when the newest recorded update of `id` failed at `version`.
	*/
	lastUpdateFailed(id, version) {
		for (let index = this.finishedOrder.length - 1; index >= 0; index -= 1) {
			const jobId = this.finishedOrder[index];
			if (jobId === void 0) continue;
			const job = this.jobs.get(jobId);
			if (job === void 0 || job.action !== "update" || job.targetId !== id) continue;
			return job.phase === "error" && job.targetVersion === version;
		}
		return false;
	}
	/** Capture the layer snapshot and the dependency names (tolerant parse). */
	async capture() {
		const rows = /* @__PURE__ */ new Map();
		let patchText = "[]\n";
		try {
			patchText = await readFile(this.facts.patchPath, "utf8");
		} catch {
			patchText = "[]\n";
		}
		try {
			const { root } = parsePatch(patchText, this.facts.patchPath);
			for (const item of root.items) {
				const id = bareRowId(item);
				if (id !== void 0) rows.set(id, bareRowEnabled(item));
			}
		} catch {}
		let bundles = [];
		let dependencies = [];
		try {
			const manifest = await readProfileManifest(this.facts.packageJsonPath);
			bundles = manifest.bundles;
			dependencies = Object.keys(manifest.dependencies);
		} catch {
			bundles = [];
			dependencies = [];
		}
		return {
			layer: {
				rows,
				bundles
			},
			bundles,
			patchText,
			dependencies
		};
	}
	/** The plugin row a finished operation produced (installed or removed). */
	async rowFor(action, spec, before, after) {
		let targetName;
		if (action === "install") targetName = after.dependencies.find((name) => !before.dependencies.includes(name));
		else targetName = before.dependencies.find((name) => !after.dependencies.includes(name)) ?? spec;
		if (targetName === void 0) return void 0;
		const specValue = await readProfileManifest(this.facts.packageJsonPath).then((manifest) => manifest.dependencies[targetName] ?? spec).catch(() => spec);
		return buildPluginRow(this.facts, targetName, specValue, after.layer.rows);
	}
	/** Run one CLI operation to settlement; an unexpected failure settles the job as error. */
	async run(job, args, timeoutMs) {
		try {
			await this.runInner(job, args, timeoutMs);
		} catch (error) {
			job.phase = "error";
			job.error = `plugin-manager: unexpected gateway failure: ${error instanceof Error ? error.message : String(error)}`;
		}
		this.retainFinished(job.id);
	}
	/** The mutation body of {@link run}. */
	async runInner(job, args, timeoutMs) {
		const binary = this.binary();
		if (binary === null) {
			job.phase = "error";
			job.error = "plugin-manager: dsh CLI not found on PATH";
			return;
		}
		const before = await this.capture();
		const output = createOutputCapture(MAX_OUTPUT_BYTES);
		const child = this.spawnCli(binary, args);
		child.stdout?.on("data", (chunk) => {
			capture(chunk, output);
		});
		child.stderr?.on("data", (chunk) => {
			capture(chunk, output);
		});
		const code = await awaitCliExit(child, output, timeoutMs);
		const tail = output.read().trim();
		const tolerated = code !== 0 && reportsIgnoredBuilds(tail) ? {
			code,
			output: tail
		} : void 0;
		if (code !== 0 && tolerated === void 0) {
			job.phase = "error";
			job.error = tail === "" ? `plugin-manager: dsh plugin ${job.action} exited with code ${String(code)}` : tail;
			return;
		}
		let after = await this.capture();
		const reconciledBundles = after.bundles;
		const stripped = await this.stripDuplicateMounts(job, before, after);
		if (stripped === void 0) return;
		if (stripped.length > 0) {
			job.notices = stripped.map((name) => ({
				id: name,
				name,
				from: "enabled",
				to: "uninstalled"
			}));
			after = await this.capture();
		}
		const conflicts = significantChanges(diffLayer(before.layer, after.layer));
		if (job.action === "install") {
			const name = this.newDependency(before, after);
			if (name === void 0) {
				job.phase = "error";
				job.error = tolerated?.output ?? "plugin-manager: dsh plugin add 报告成功，但 profile 未新增任何依赖（安装未生效）";
				return;
			}
			if (await this.bundleSelectionMissing(name, reconciledBundles)) {
				job.phase = "error";
				job.error = this.halfMountError(name, "dsh plugin add 只写入了依赖，", tolerated);
				return;
			}
			const duplicate = await this.detectDuplicateClaims(before, after);
			if (duplicate !== void 0) {
				await this.rollbackInstall(job, name, `与现有插件的入口 id 冲突（${duplicate.ids.join(", ")}）`, conflicts);
				return;
			}
			const missing = await this.unresolvableInsertNames(name);
			if (missing.length > 0) {
				await this.rollbackInstall(job, name, `入口引用了不可解析的包（${missing.join(", ")}）`, conflicts);
				return;
			}
			await this.verifyBoot(job, before, after, conflicts);
			if (job.phase === "error") return;
		} else if (job.action === "update") {
			const targetId = job.targetId;
			const targetVersion = job.targetVersion;
			if (targetId === void 0 || targetVersion === void 0 || !after.dependencies.includes(targetId)) {
				job.phase = "error";
				job.error = tolerated?.output ?? "plugin-manager: dsh plugin add 报告成功，但目标插件未保留在 profile 中（更新未生效）";
				return;
			}
			const manifest = await readProfileManifest(this.facts.packageJsonPath);
			const updated = await buildPluginRow(this.facts, targetId, manifest.dependencies[targetId] ?? job.spec, after.layer.rows);
			if (updated.version !== targetVersion) {
				job.phase = "error";
				job.error = tolerated?.output ?? `plugin-manager: dsh plugin add 报告成功，但 ${targetId} 仍为 ${updated.version}，预期 ${targetVersion}（更新未生效）`;
				return;
			}
			if (await this.bundleSelectionMissing(targetId, reconciledBundles, before.bundles.includes(targetId))) {
				job.phase = "error";
				job.error = this.halfMountError(targetId, "dsh plugin add 更新了版本，但 ", tolerated);
				return;
			}
			job.plugin = updated;
			const dump = await this.verifyBoot(job, before, after, conflicts);
			if (job.phase === "error") return;
			if (await this.pruneOrphanOverrides(job, dump) === void 0) return;
		} else if (before.dependencies.find((candidate) => !after.dependencies.includes(candidate)) === void 0) {
			job.phase = "error";
			job.error = tolerated?.output ?? "plugin-manager: dsh plugin remove 报告成功，但依赖仍在 profile 中（卸载未生效）";
			return;
		}
		job.conflicts = conflicts.map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
		if (job.action === "install" || job.action === "remove") job.plugin = await this.rowFor(job.action, job.spec, before, after);
		if (tolerated !== void 0) this.recordToleratedExit(job, tolerated);
		job.phase = "done";
	}
	/**
	* Carry an accepted non-zero exit to the caller and to the host log.
	*
	* Every post-check passed, so the change landed and the job settles `done`;
	* the pnpm output is kept anyway, because it is the only record that a
	* dependency was installed without its build script — a fact the next boot
	* reports as a missing native module, with nothing left to attribute it to.
	* @param job - the job the run settles.
	* @param tolerated - the exit the profile overruled.
	*/
	recordToleratedExit(job, tolerated) {
		job.warnings = [...job.warnings ?? [], tolerated.output];
		console.warn(`[plugin-manager] 退出码 ${String(tolerated.code)} 已按完成处理：profile 变更已落地，pnpm 只是跳过了构建脚本（可用 pnpm approve-builds 复核）：\n${tolerated.output}`);
	}
	/**
	* Post-mutation duplicate-mount safeguard (B9): remove the bundles entries
	* the CLI's reconciliation newly added for packages the before-state
	* composition already mounted through a patch row. The write goes through
	* the manifest's safe path (backup + tmp + atomic rename); entries the
	* user had before and entries with no row mount are never touched. A
	* failure of the guard itself settles the job as an error — a boot-breaking
	* bundles state is never left silently.
	* @param job - the settling job (error target on guard failure).
	* @param before - state captured before the CLI run.
	* @param after - state captured after the CLI run.
	* @returns the stripped entries, or undefined when the job failed.
	*/
	async stripDuplicateMounts(job, before, after) {
		try {
			const strip = await duplicateMountBundles(this.facts, {
				patchText: before.patchText,
				dependencies: before.dependencies,
				rowEnabled: before.layer.rows
			}, before.layer.bundles, after.layer.bundles);
			if (strip.length === 0) return [];
			await stripProfileBundles(this.facts.packageJsonPath, strip);
			return strip;
		} catch (error) {
			job.phase = "error";
			job.error = `plugin-manager: 重复挂载保护写回失败：${error instanceof Error ? error.message : String(error)}（profile 的 dsh.profile.bundles 可能仍处于重复挂载状态，下次启动前请手动检查 ${this.facts.packageJsonPath}）`;
			return;
		}
	}
	/**
	* Compose the profile with the CLI's read-only `--dump-config` probe and
	* return the dump text. Composition writes nothing and binds no port, so it
	* is safe on every runtime — including an application-owned profile whose
	* *writes* the CLI refuses. A run that cannot compose (no CLI on this
	* runtime, a non-zero exit, a spawn failure) reports undefined, and the
	* caller must then leave the profile alone instead of guessing at the entry
	* set.
	* @returns the composed dump text, or undefined when it is unavailable.
	*/
	async compositionOf() {
		const binary = this.binary();
		if (binary === null) return void 0;
		try {
			const output = createOutputCapture(MAX_OUTPUT_BYTES);
			const child = this.spawnCli(binary, [
				"--profile",
				this.facts.profileName,
				"--dump-config"
			]);
			child.stdout?.on("data", (chunk) => {
				capture(chunk, output);
			});
			child.stderr?.on("data", (chunk) => {
				capture(chunk, output);
			});
			return await awaitCliExit(child, output, 9e4) === 0 ? output.read() : void 0;
		} catch {
			return;
		}
	}
	/**
	* The entry ids a user-layer override may still point at: the composed ids
	* plus every id the bundles the profile lists still declare.
	*
	* The composition alone does not prove a row is retired. A host that
	* composes while a bundle is being replaced — the remove-then-install half of
	* an application-owned update, or an upgrade whose packages are half
	* installed — composes *without* the rows of the bundle that is momentarily
	* gone, and pruning on that probe deletes the user's override for a row that
	* still exists (0.4.7 lost `web-ui-remote-web-ui` and `ui-schedule` this
	* way). Declarations live in the bundle layers, so they survive that window.
	*
	* Every listed bundle therefore has to answer with the declarations the
	* loader will actually mount, which for an installation-provided bundle is
	* the installation's copy rather than a profile copy that never existed
	* ({@link bundleLayerDir}).
	* @param composed - the entry ids of the composition probe.
	* @returns the ids to keep, or undefined when a declared layer cannot be
	* read, which proves nothing either way and must leave the file alone.
	*/
	async liveOverrideIds(composed) {
		const live = new Set(composed);
		let manifest;
		try {
			manifest = await readProfileManifest(this.facts.packageJsonPath);
		} catch {
			return;
		}
		const binary = this.binary();
		for (const name of manifest.bundles) {
			const dir = await this.bundleLayerDir(name, manifest.dependencies, binary);
			if (dir === void 0) return void 0;
			let text;
			try {
				text = await readFile(join(dir, "cordis.patch.yml"), "utf8");
			} catch (error) {
				if (error.code === "ENOENT") continue;
				return;
			}
			try {
				for (const id of declaredRowIds(text, join(dir, "cordis.patch.yml"))) live.add(id);
			} catch {
				return;
			}
		}
		return live;
	}
	/**
	* The directory whose `cordis.patch.yml` declares one listed bundle's rows,
	* or undefined when those declarations cannot be known.
	*
	* The profile's own copy answers whenever it is installed. A profile that
	* lists a bundle its own `node_modules` does not carry is normally a
	* CLI-created profile naming the installation's bundles — it never installs
	* `@deepseek-ai/dsh-base` or `@deepseek-ai/dsh-web-app`, the loader mounts
	* them out of the DSH installation, and {@link hostBundleDir} names that copy,
	* whose rows are by construction the ones this boot carries.
	*
	* Everything else that reads as missing is a package this profile installs
	* itself, caught mid-install or mid-replace. Its rows can be declared by the
	* copy that is gone and by no other, so they are unknown, never empty:
	* pruning on that guess is how 0.4.7 lost the user's `web-ui-remote-web-ui`
	* and `ui-schedule` overrides. The profile's own dependency list separates
	* the two cases, because it is written by the same pnpm call that creates the
	* directory: a dependency is this profile's package, so a missing directory
	* there is unfinished work rather than an installation-provided bundle.
	* @param name - one entry of `dsh.profile.bundles`.
	* @param dependencies - the profile manifest's dependency map.
	* @param binary - the dsh CLI path, or null when this runtime has none.
	* @returns the declaring package directory, or undefined when unknown.
	*/
	async bundleLayerDir(name, dependencies, binary) {
		const dir = join(this.facts.profileDir, "node_modules", ...name.split("/"));
		try {
			await readFile(join(dir, "package.json"), "utf8");
			return dir;
		} catch {}
		if (Object.hasOwn(dependencies, name)) return void 0;
		return hostBundleDir(binary, name);
	}
	/**
	* The entry names the installed bundles' own rows carry, by entry id.
	*
	* The loader inserts one row per id and takes that row's name from the
	* bundle's own patch file, so this map is the very fact the loader composes:
	* a profile row naming something else is a row the loader skips.
	*
	* @returns the live names, or undefined when a bundle's patch cannot be read
	*   (which proves nothing either way and must leave the profile alone).
	*/
	async liveEntryNames() {
		const names = /* @__PURE__ */ new Map();
		let manifest;
		try {
			manifest = await readProfileManifest(this.facts.packageJsonPath);
		} catch {
			return;
		}
		for (const name of manifest.bundles) {
			const dir = join(this.facts.profileDir, "node_modules", ...name.split("/"));
			let text;
			try {
				text = await readFile(join(dir, "cordis.patch.yml"), "utf8");
			} catch (error) {
				if (error.code === "ENOENT") continue;
				return;
			}
			for (const row of insertRowsOf(text)) {
				if (row.id === void 0 || row.name === void 0) continue;
				names.set(row.id, row.name);
			}
		}
		return names;
	}
	/**
	* Point the profile's own rows at the packages that now carry those entry ids.
	*
	* A bundle that renames a row's package leaves every profile row that named
	* the old one dead: the include patch semantics skip a row whose name does
	* not match the inserted row, and the skip takes the whole row with it — a
	* config row stops configuring and a `disabled` override stops disabling,
	* both without a word in the browser. Issue #1901 moved the aggregate's
	* family rows from the `@linxin666/dsh-web-all/<family>` subpath to the
	* real package, so every profile row written before that upgrade went dead
	* with it.
	*
	* The repair is idempotent and writes only when a row actually changed, so a
	* healthy profile is never rewritten.
	*
	* @returns the repaired rows, in file order.
	*/
	async repairProfileRowNames() {
		const names = await this.liveEntryNames();
		if (names === void 0 || names.size === 0) return [];
		let text;
		try {
			text = await readFile(this.facts.patchPath, "utf8");
		} catch {
			return [];
		}
		let repaired;
		try {
			repaired = repairStaleRowNames(text, this.facts.patchPath, names);
		} catch {
			return [];
		}
		if (repaired.repaired.length === 0) return [];
		await writePatchAtomic(this.facts.patchPath, repaired.text);
		return repaired.repaired;
	}
	/**
	* Post-update orphan guard: drop this package's own enablement overrides
	* whose entry id neither the composed *target* profile nor any bundle layer
	* still declares. The composition is the loader's own after the update
	* ({@link composedEntryIdsOf}), widened by the bundle layers' declarations
	* ({@link liveOverrideIds}) because a composition taken mid-upgrade omits
	* rows that still exist. A retired row would otherwise leave a stale
	* override that the loader reports on every boot as
	* `patch: entry "<id>" not found`.
	*
	* The stale-row-name repair ({@link repairProfileRowNames}) runs first and
	* on its own authority, so a profile whose bundle declarations cannot be
	* resolved is repaired even though the prune then writes nothing.
	*
	* Nothing is written when nothing is orphaned — a second run over a pruned
	* profile returns the input text untouched, so no write and no second backup
	* happen — and an unobtainable composition leaves the file as it is instead
	* of emptying it. A write that does fail settles the job as an error the way
	* every other post-mutation patch write in this transaction does, with the
	* backup the write helper takes first left in place.
	* @param job - the settling job (error target on write failure).
	* @param dumpText - an already captured composition, when the caller has one.
	* @returns the pruned entry ids, or undefined when the job failed.
	*/
	async pruneOrphanOverrides(job, dumpText) {
		try {
			const repaired = await this.repairProfileRowNames();
			if (repaired.length > 0) console.warn("[plugin-manager] 已修复 profile 中失效的行名：" + repaired.map((row) => `${row.id}（${row.from} → ${row.to}）`).join("、"));
		} catch (error) {
			console.warn("[plugin-manager] profile 行名修复失败：" + (error instanceof Error ? error.message : String(error)));
		}
		const dump = dumpText ?? await this.compositionOf();
		if (dump === void 0) return [];
		const composed = composedEntryIdsOf(dump);
		if (composed === void 0) return [];
		const live = await this.liveOverrideIds(composed);
		if (live === void 0) return [];
		let text;
		try {
			text = await readFile(this.facts.patchPath, "utf8");
		} catch {
			return [];
		}
		let pruned;
		try {
			pruned = pruneOrphanRowOverrides(text, this.facts.patchPath, live);
		} catch {
			return [];
		}
		if (pruned.pruned.length === 0) return [];
		try {
			await writePatchAtomic(this.facts.patchPath, pruned.text);
			return pruned.pruned;
		} catch (error) {
			job.phase = "error";
			job.error = `plugin-manager: 失效行覆盖清理写回失败：${error instanceof Error ? error.message : String(error)}（备份在 ${this.facts.patchPath}.bak-plugin-manager，下次启动前请手动检查 ${this.facts.patchPath}）`;
			return;
		}
	}
	/**
	* Roll back a freshly installed dependency through the official remove
	* path (which also drops its bundle), then settle the job as an error.
	* This is the owner-aware conflict resolution: the existing plugin keeps
	* its entry ids and enablement untouched.
	*/
	async rollbackInstall(job, name, reason, conflicts) {
		let rolledBack = false;
		let tail = "";
		const binary = this.binary();
		if (binary !== null) {
			const output = createOutputCapture(MAX_OUTPUT_BYTES);
			const child = this.spawnCli(binary, [
				"plugin",
				"--profile",
				this.facts.profileName,
				"remove",
				name
			]);
			child.stdout?.on("data", (chunk) => {
				capture(chunk, output);
			});
			child.stderr?.on("data", (chunk) => {
				capture(chunk, output);
			});
			rolledBack = await awaitCliExit(child, output, REMOVE_TIMEOUT_MS) === 0;
			tail = output.read().trim();
		}
		job.phase = "error";
		job.error = rolledBack ? `plugin-manager: ${reason}，已自动回滚 ${name}` : `plugin-manager: ${reason}；自动回滚失败，请手动执行 dsh plugin --profile ${this.facts.profileName} remove ${name}${tail === "" ? "" : `：\n${tail}`}`;
		conflicts.push({
			id: name,
			from: "enabled",
			to: "uninstalled"
		});
		job.conflicts = conflicts.map((change) => ({
			id: change.id,
			name: change.id,
			from: change.from,
			to: change.to
		}));
	}
	/**
	* Insert-entry package names of one installed dependency that resolve
	* nowhere: not the dependency itself, not another profile dependency, not
	* an official @deepseek-ai/* package, and absent from every node_modules
	* the loader could import them from. Import-time failures beyond this
	* static check still surface only at the first real boot.
	*/
	async unresolvableInsertNames(name) {
		const moduleDir = join(this.facts.profileDir, "node_modules", ...name.split("/"));
		let text;
		try {
			text = await readFile(join(moduleDir, "cordis.patch.yml"), "utf8");
		} catch {
			return [];
		}
		const missing = [];
		for (const row of insertRowsOf(text)) {
			const target = row.name;
			if (target === void 0 || target === "") continue;
			if (target === name) continue;
			if (target.startsWith("@deepseek-ai/")) continue;
			if (existsSync(join(this.facts.profileDir, "node_modules", ...target.split("/")))) continue;
			if (existsSync(join(moduleDir, "node_modules", ...target.split("/")))) continue;
			missing.push(target);
		}
		return missing;
	}
	/** The new dependency of an install, when one exists. */
	newDependency(before, after) {
		return after.dependencies.find((name) => !before.dependencies.includes(name));
	}
	/**
	* Whether a run wrote a package that declares its own bundle without the
	* profile selecting it.
	*
	* The landing reads in {@link runInner} look at `dependencies` alone, and
	* pnpm writes that line before the build-script gate decides the exit: a
	* dependency is not a mount. A package declaring `dsh.bundle` is only
	* reachable through `dsh.profile.bundles`, so a selection that never landed
	* (a fresh install) or left with the run (a replacement of a selected
	* package) is a half mount: the composition carries not one row of it while
	* every other check passes.
	* @param name - the dependency the run added or targeted.
	* @param bundles - the selection the CLI's own run left behind, read before
	*   the duplicate-mount strip can correct its entries.
	* @param required - whether the selection has to be present: always for a
	*   fresh install, and for a replacement only when the profile already
	*   selected the package (a patch-row mount was never selected to lose).
	* @returns whether a bundle-declaring package ended up unselected.
	*/
	async bundleSelectionMissing(name, bundles, required = true) {
		if (!required || bundles.includes(name)) return false;
		return declaresBundle(this.facts, name);
	}
	/**
	* The diagnostic for {@link bundleSelectionMissing}: which package the
	* composition does not mount, and the two steps that repair it. Repeating the
	* same command cannot — the CLI reconciles only the dependencies it newly
	* added — so the remedy is an approval followed by remove and add.
	* @param name - the dependency left unselected.
	* @param lead - the run's own prefix for the sentence.
	* @param tolerated - the accepted non-zero exit, whose pnpm tail names the
	*   build scripts it skipped.
	* @returns the error text.
	*/
	halfMountError(name, lead, tolerated) {
		const reason = `${lead}${name} 未进入 dsh.profile.bundles（半挂载：该组合不会挂载它）。请先在 ${join(this.facts.profileDir, "pnpm-workspace.yaml")} 的 allowBuilds 里把要批准的包键写成 \`<包名>: true\` 的映射形式（写成列表会被 pnpm 改写成占位条目），再 dsh plugin --profile ${this.facts.profileName} remove ${name} 后重新 add`;
		return tolerated === void 0 ? `plugin-manager: ${reason}` : `plugin-manager: ${reason}：\n${tolerated.output}`;
	}
	/** The claimed entry ids of one installed dependency (its own bundle patch, or its name). */
	claimedEntriesOf(name) {
		return claimedEntryIdsOf(this.facts, name);
	}
	/** Whether the new install claims an entry id another plugin already holds. */
	async detectDuplicateClaims(before, after) {
		const name = this.newDependency(before, after);
		if (name === void 0) return void 0;
		const claimed = await this.claimedEntriesOf(name);
		const taken = new Set(after.layer.rows.keys());
		for (const dep of after.dependencies) {
			if (dep === name) continue;
			for (const id of await this.claimedEntriesOf(dep)) taken.add(id);
		}
		const overlap = overlappingIds(claimed, taken);
		if (overlap.length === 0) return void 0;
		return {
			name,
			ids: overlap
		};
	}
	/**
	* Boot preflight after an install or update: compose the profile with the
	* CLI's `--dump-config` (resolves every entry without binding the port). A
	* failure that implicates the new plugin disables it so the next start
	* cannot fail; an unrelated failure is reported without touching anything.
	* The captured dump is returned on success so the update path can read the
	* composed entry set from the same probe (see {@link pruneOrphanOverrides}).
	* @returns the composed dump text, or undefined when the preflight did not
	*   produce one (no CLI on this runtime, or a failure the caller must read
	*   from `job`).
	*/
	async verifyBoot(job, before, after, conflicts) {
		const binary = this.binary();
		if (binary === null) return void 0;
		const name = this.newDependency(before, after);
		const verifyOutput = createOutputCapture(MAX_OUTPUT_BYTES);
		const child = this.spawnCli(binary, [
			"--profile",
			this.facts.profileName,
			"--dump-config"
		]);
		child.stdout?.on("data", (chunk) => {
			capture(chunk, verifyOutput);
		});
		child.stderr?.on("data", (chunk) => {
			capture(chunk, verifyOutput);
		});
		const code = await awaitCliExit(child, verifyOutput, 9e4);
		const dump = verifyOutput.read();
		if (code === 0) return dump;
		const tail = dump.trim();
		if (name === void 0) {
			job.phase = "error";
			job.error = tail === "" ? "plugin-manager: boot preflight failed" : tail;
			return;
		}
		const claimed = await this.claimedEntriesOf(name);
		if (tail.includes(name) || claimed.some((id) => tail.includes(id))) await this.rollbackInstall(job, name, `启动预检失败${tail === "" ? "" : `：\n${tail}`}`, conflicts);
		else {
			job.phase = "error";
			job.error = tail === "" ? "plugin-manager: 启动预检失败（与本次安装无关）" : `plugin-manager: 启动预检失败（与本次安装无关）：\n${tail}`;
		}
	}
};
//#endregion
//#region src/host/http.ts
/** Default body cap for readJsonBody: 64 KiB. */
const DEFAULT_JSON_BODY_MAX_BYTES = 64 * 1024;
/** Family-default JSON response headers; callers may append or override. */
const JSON_HEADERS = {
	"content-type": "application/json; charset=utf-8",
	"referrer-policy": "no-referrer"
};
/**
* Lenient bounded body reader: parse a request body as JSON, or null on an
* empty body, invalid JSON, or a body past maxBytes (default 64 KiB).
* Overflow destroys the request instead of draining the remainder (no drain
* call, matching the current repo-wide behavior); callers must not keep
* reading the request afterwards. With objectOnly, non-JSON-object payloads
* also yield null.
*/
async function readJsonBody(req, opts = {}) {
	const maxBytes = opts.maxBytes ?? DEFAULT_JSON_BODY_MAX_BYTES;
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		const buffer = chunk;
		size += buffer.length;
		if (size > maxBytes) {
			req.destroy();
			return null;
		}
		chunks.push(buffer);
	}
	const text = Buffer.concat(chunks).toString("utf8");
	if (text === "") return null;
	try {
		const parsed = JSON.parse(text);
		if (opts.objectOnly && !isJsonObject(parsed)) return null;
		return parsed;
	} catch {
		return null;
	}
}
/** Whether a value is a JSON object: typeof object, not null, not an array. */
function isJsonObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
* Request init that asks a remote origin for an uncompressed body.
*
* The DSH host boots `@deepseek-ai/dsh-http-proxy`, whose top-level import of
* the npm `undici` copy replaces the legacy `undici.globalDispatcher.1` slot
* Node's built-in `fetch()` reads. That cross-major wrapper drops the
* `content-encoding` header and automatic decompression, so a plain fetch
* resolves to raw gzip/brotli/zstd bytes — compressed noise no JSON or text
* consumer can read. Every host fetch that parses a remote body must request
* identity encoding. Caller headers survive; `accept-encoding` is forced to
* `identity` because a caller value has no decoder behind it in this host.
* @param init - the caller's request init (signal, headers, method, ...).
* @returns a copy with `accept-encoding: identity` merged in.
*/
function withIdentityEncoding(init = {}) {
	const headers = new Headers(init.headers);
	headers.set("accept-encoding", "identity");
	return {
		...init,
		headers
	};
}
/**
* Write one JSON response. Default headers are the family defaults
* (content-type and referrer-policy); caller headers are appended or
* override them.
*/
function writeJson(res, status, body, headers = {}) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		...JSON_HEADERS,
		...headers
	});
	res.end(payload);
}
//#endregion
//#region src/host/loopback.ts
/** IPv4 127/8 predicate (four decimal octets, first == 127). */
function isIPv4Loopback(v4) {
	const parts = v4.split(".");
	return parts.length === 4 && parts[0] === "127" && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}
/** Whether a socket remote address names the loopback range (127/8, ::1, IPv4-mapped). */
function isLoopbackAddress(address) {
	if (address === void 0) return false;
	const normalized = address.toLowerCase();
	if (normalized === "::1") return true;
	if (normalized.startsWith("::ffff:")) return isIPv4Loopback(normalized.slice(7));
	return isIPv4Loopback(normalized);
}
/** Whether a normalized URL hostname names the loopback authority (localhost, [::1], 127/8). */
function isLoopbackHostname(hostname) {
	if (hostname === "localhost" || hostname === "[::1]") return true;
	return isIPv4Loopback(hostname);
}
/**
* Whether a reverse proxy stood between the client and this host: the request
* carries CF-Connecting-IP or X-Forwarded-For. Either header is stamped by a
* hop that forwards traffic, so the request did not originate on this machine.
* @param request - node HTTP request.
* @returns true when a forwarding header is present.
*/
function isProxiedRequest(request) {
	return request.headers["cf-connecting-ip"] !== void 0 || request.headers["x-forwarded-for"] !== void 0;
}
/**
* Request-level trust fence: a loopback socket address AND a loopback Host
* header, plus browser same-origin markers. The socket address is
* authoritative for a direct connection; a request that carries a forwarding
* header is refused outright, because a proxy in front of the host makes both
* the socket address and the Host header describe the proxy rather than the
* client. X-Forwarded-For is therefore never evidence *for* loopback.
*/
function isLoopbackRequest(request) {
	if (!isLoopbackAddress(request.socket.remoteAddress)) return false;
	if (isProxiedRequest(request)) return false;
	const host = request.headers.host;
	if (typeof host !== "string") return false;
	let hostUrl;
	try {
		hostUrl = new URL("http://" + host);
	} catch {
		return false;
	}
	if (!isLoopbackHostname(hostUrl.hostname)) return false;
	if (request.headers["sec-fetch-site"] === "cross-site") return false;
	const origin = request.headers.origin;
	if (origin === void 0) return true;
	try {
		return new URL(origin).host === hostUrl.host;
	} catch {
		return false;
	}
}
//#endregion
//#region src/core/version.ts
const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
/**
* Parse a DSH host or package version string.
* @param value - e.g. `0.1.0-rc.8`, `v1.2.3`.
* @returns the parsed version, or undefined when malformed.
*/
function parseDshVersion(value) {
	const match = VERSION_PATTERN.exec(value.trim());
	if (match === null) return void 0;
	const prereleaseParts = match[4] === void 0 ? [] : match[4].split(".");
	if (prereleaseParts.some((part) => part === "")) return void 0;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		prerelease: prereleaseParts.map((part) => /^\d+$/.test(part) ? Number(part) : part)
	};
}
/**
* Read the declared DSH minimum from a published registry manifest:
* `dsh.engines.dsh` first, top-level `engines.dsh` next, and
* `peerDependencies["@deepseek-ai/dsh"]` last, which is where a package that
* only declares the host as a peer still gets gated at boot.
* Defensive against malformed or untrusted metadata: anything that is not a
* non-empty string reads as absent.
* @param manifest - the decoded registry version manifest.
* @returns the declared minimum, or undefined when not declared.
*/
function dshRequirementOf(manifest) {
	const dshEngines = manifest.dsh?.engines;
	const engines = manifest.engines?.dsh;
	const peers = manifest.peerDependencies?.["@deepseek-ai/dsh"];
	const value = dshEngines?.dsh ?? engines ?? peers;
	return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
//#endregion
//#region src/host/dsh-compat.ts
/**
* The DSH runtime compatibility verdict for one declared plugin requirement,
* evaluated the way the official boot gate evaluates it
* (`evaluatePluginCompatibility` in app-boot's `plugin-compatibility.ts`):
* the requirement is a node-semver range and the host satisfies it when
* `semver.satisfies(host, range, { includePrerelease: true })` holds. Every
* legal range form therefore decides: `||` alternatives, `^` and `~`,
* whitespace-separated comparators, x-ranges, and prerelease tags compared as
* ordinary versions.
*
* The requirement itself comes from `dshRequirementOf` in
* `../core/version.ts`, which owns the field priority (this module only
* decides the verdict). Host-only on purpose: `semver` is a node package and
* must never be reachable from the browser half, which renders the same
* declaration through the regex-only `displayMinimumVersion`.
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/**
* Decide whether the running DSH host satisfies a declared requirement range.
* @param host - the running DSH host version.
* @param range - the declared requirement, in any node-semver range form.
* @returns `satisfied` when the host satisfies the declaration,
* `host-too-low` when it was compared and does not, and `unverifiable` when
* no comparison could be made. Callers fail closed on the last two (issue
* #754) but must not describe them with the same words.
*/
function evaluateDshCompatibility(host, range) {
	if (range.trim() === "") return { verdict: "unverifiable" };
	if (semver.validRange(range) === null) return { verdict: "unverifiable" };
	if (semver.valid(host) === null) return { verdict: "unverifiable" };
	return semver.satisfies(host, range, { includePrerelease: true }) ? { verdict: "satisfied" } : { verdict: "host-too-low" };
}
//#endregion
//#region src/host/legacy-migration.ts
/**
* Deterministic mapping for the dsh-web aggregate package rename.
*
* The runtime identifiers (web-ui-* rows, settings section, API paths,
* storage keys) stay frozen; only the npm aggregate package name changes.
* This module is the single migration map for the plugin-manager update job,
* the one official writer that rewrites a user profile.
*/
/** The previously published aggregate package name. */
const LEGACY_AGGREGATE = "@linxin666/dsh-web-ui-all";
/** The current aggregate package name. */
const CURRENT_AGGREGATE = "@linxin666/dsh-web-all";
/** The only supported legacy aggregate migration. */
const LEGACY_AGGREGATE_MIGRATION = {
	from: LEGACY_AGGREGATE,
	to: CURRENT_AGGREGATE
};
/** Whether a package name is the legacy aggregate. */
function isLegacyAggregate(name) {
	return name === LEGACY_AGGREGATE;
}
/** Return the migration for a package name, or undefined when not legacy. */
function legacyMigrationFor(name) {
	return isLegacyAggregate(name) ? LEGACY_AGGREGATE_MIGRATION : void 0;
}
/**
* Build the exact target install spec for one legacy aggregate source.
*
* Local repository links are rewritten in place so development checkouts
* keep using the repository tree; every other source is migrated through the
* published package pinned to the family release version.
*/
function targetSpecForLegacy(sourceSpec, familyVersion) {
	const raw = sourceSpec.trim();
	if (raw.startsWith("link:") || raw.startsWith("file:")) {
		const prefix = raw.slice(0, raw.indexOf(":"));
		const target = raw.slice(prefix.length + 1);
		const index = target.lastIndexOf("dsh-web-ui-all");
		if (index === -1) return void 0;
		return `${prefix}:${target.slice(0, index) + "dsh-web-all" + target.slice(index + 14)}`;
	}
	if (familyVersion === "") return void 0;
	return `${CURRENT_AGGREGATE}@${familyVersion}`;
}
//#endregion
//#region src/host/detached-work.ts
/**
* Run one piece of work outside the caller's async context.
*
* A Host mutation that runs inside `hmr.runExclusive` marks the running async
* context with an AsyncLocalStorage store. Side effects on that path that write
* a file the HMR config watcher refreshes from - `cordis.patch.yml` above all -
* must not run under that mark, or the watcher's refresh re-enters the
* exclusive transaction and is refused with "HMR transactions cannot be nested"
* (#1751, #1754, #1816).
*
* Deferring is NOT enough, and the earlier belt that this one replaces was
* built on a disproven premise: Node propagates an AsyncLocalStorage store into
* `setImmediate`, into `node:timers`, into promise continuations, and into any
* AsyncResource scoped to the current async id. Measured on Node 24:
*
* ```
* als.run(true, () => setImmediate(() => als.getStore()))   // -> true
* ```
*
* What DOES start clean is an AsyncResource whose `triggerAsyncId` is not the
* transaction. A resource created once at module scope - that is, before any
* transaction existed - carries no store, and everything it schedules inherits
* that emptiness rather than the caller's mark:
*
* ```
* const detached = new AsyncResource('...')      // module scope
* als.run(true, () => detached.runInAsyncScope(() => setImmediate(() => als.getStore())))
* // -> undefined
* ```
*
* @module dsh-web-shared/host/detached-work
*/
/**
* The escape hatch, created at module scope on purpose: a resource built while
* a transaction is running would capture that transaction, so this single
* instance is the only one the module ever needs. It carries no context of its
* own, so every job run through it starts from the process's root context.
*/
const DETACHED = new AsyncResource("dsh-web:detached-work", { triggerAsyncId: 0 });
/**
* Run `work` outside the caller's AsyncLocalStorage context.
*
* The call itself is synchronous - this schedules, it does not defer. Work that
* must not block the caller should schedule its own `setImmediate` inside
* `work`, which then also starts clean because it inherits this resource's
* empty context rather than the caller's.
*
* @param work - the side effect to detach from the caller's async context.
* @returns whatever `work` returns.
*/
function runDetached(work) {
	return DETACHED.runInAsyncScope(work);
}
//#endregion
//#region src/core/protocol.ts
/**
* The unit name shape a systemd restart may name. Deliberately conservative:
* the host derives the value from its own cgroup and the browser re-validates
* it before the confirmation names a unit, so a value outside this shape is
* wire drift rather than a unit worth restarting. The one position that is
* refused is a leading `-`: this name travels as the last argv element of
* `systemctl --user restart --no-block <unit>`, where a leading `-` reads as
* another option instead of a unit. Everything else systemd itself accepts is
* kept, including a first `_` or `:` (`_x.service` and `:x.service` are
* valid unit names).
*/
const SYSTEMD_UNIT_RE = /^(?!-)[a-zA-Z0-9:_.@-]+\.service$/;
/** Whether a value is a systemd unit name this package asks systemd to restart. */
function isSystemdUnitName(value) {
	return SYSTEMD_UNIT_RE.test(value);
}
//#endregion
//#region src/host/restart.ts
/**
* Restart planning and execution for the plugin-manager gateway.
*
* The plugin page's restart action exists to make an applied plugin update
* effective, which means the DSH host process must come back with the new
* packages loaded. How that is achieved depends entirely on who launched this
* process, and the host can only tell that from its own facts:
*
* - A packaged Desktop launch (the Electron shell's child process, see
*   isPackagedDesktopArgv / ELECTRON_RUN_AS_NODE) cannot be relaunched by a
*   plugin: Electron owns the process tree, and anything this process spawns
*   would fight the shell for the same port while Electron reports the host as
*   crashed. The plugin therefore stops the host and lets the shell run the
*   restart it already owns (app.relaunch(), the same recovery action the
*   Desktop app offers after installing a downloaded update). Mode 'shell'.
*   That only holds for a shell that ACTUALLY restarts a host that exits. A
*   shell that merely reports the stop leaves a dead window with no host —
*   strictly worse than not restarting at all — so the shell must announce the
*   guarantee in {@link SHELL_RESTART_CAPABILITY_ENV}; a host that sees no such
*   marker answers 'manual' instead of stopping itself (see
*   {@link shellRestartIsSupported}).
* - A host that systemd started is restarted by systemd: the manager owns this
*   process tree, so asking it to restart the unit is the one action that
*   survives this process stopping. The host proves that case from its own
*   cgroup and environment ({@link readSystemdFacts}) and names the unit it
*   asks; the request goes out after the response, because the stop job starts
*   the moment the request is queued. Mode 'systemd'. A system unit keeps the
*   manual answer: restarting it needs privileges this process does not have.
* - A host this plugin can prove is a terminal launch (an interactive stdio
*   pair, no Electron in the environment) is restarted in place: a detached
*   helper waits for this process to exit and re-executes the same command
*   line, so the port is free before the replacement binds it. Mode 'relaunch'.
* - Everything else — a supervisor-managed launch with piped stdio, a shell
*   this plugin cannot identify — is left alone: the route answers 'manual'
*   and this process keeps running rather than dying with no replacement.
*   Mode 'manual'.
*
* The decision is pure ({@link planRestart}) so the modes are testable without
* spawning anything; {@link performRestart} is the effectful half.
* @module @linxin666/dsh-client-ui-plugin-manager/host
*/
/**
* The cgroup path of one `/proc/self/cgroup` line: cgroup v1 writes
* `<id>:<controllers>:<path>` and v2 writes `0::<path>`. A bare path is
* returned unchanged, so the pure parser accepts either form.
* @param line - one cgroup line, or a path already stripped of its fields.
* @returns the cgroup path.
*/
function cgroupPathOf(line) {
	const cut = line.indexOf(":", line.indexOf(":") + 1);
	return cut === -1 ? line : line.slice(cut + 1);
}
/** The user manager's own unit (`user@1000.service`), the cgroup it runs in. */
const USER_MANAGER_UNIT_RE = /^user@\d+\.service$/;
/**
* Read the systemd-service facts out of a cgroup path and a launch environment,
* without touching the system.
*
* All three markers must hold, and each one is what makes a false positive a
* real hazard rather than a wrong label:
* - The cgroup's last segment is the decisive one: only a `*.service` unit of
*   the conservative shape this package accepts on the wire names a service,
*   while a scope, a session, or a container path is not a unit. A process this
*   host starts by hand lands in a scope of its own or shares the host's
*   cgroup, so this segment is what separates a service from what runs inside
*   one.
* - `INVOCATION_ID` rules a launch out but proves nothing on its own: every
*   process this host starts inherits the host's own marker unchanged, so its
*   presence is indistinguishable from the host's. It is what rejects a cgroup
*   path that ends in a service unit only because some other tool put the
*   process there, which is not a service any manager restarts on request.
* - The slice says which manager owns it. Only this user's manager is
*   reachable without privileges, and it is reachable only through its own
*   socket ({@link readSystemdFacts} checks that; this parser takes the answer).
*
* The user manager's own cgroup ends in `user@<uid>.service`. That is a unit
* name of this shape, and restarting it takes down every service the manager
* runs, so it is refused rather than read as this host's own unit.
* @param cgroup - the cgroup path (or a whole `/proc/self/cgroup` line).
* @param env - the launch environment.
* @param managerSocket - whether this user's systemd manager socket exists.
* @returns the unit and its scope, or undefined when this is not a service
*   this package can ask for a restart.
*/
function parseSystemdFacts(cgroup, env, managerSocket) {
	const invocation = env.INVOCATION_ID;
	if (invocation === void 0 || invocation === "") return void 0;
	const path = cgroupPathOf(cgroup.trim());
	const scope = path.startsWith("/user.slice/") ? "user" : path.startsWith("/system.slice/") ? "system" : void 0;
	if (scope === void 0) return void 0;
	if (scope === "user" && !managerSocket) return void 0;
	const unit = path.slice(path.lastIndexOf("/") + 1);
	if (!isSystemdUnitName(unit)) return void 0;
	if (USER_MANAGER_UNIT_RE.test(unit)) return void 0;
	return {
		unit,
		scope
	};
}
/** Whether this user's systemd manager socket exists (the only way to reach it). */
function userManagerSocketExists(env) {
	const runtimeDir = env.XDG_RUNTIME_DIR;
	if (runtimeDir === void 0 || runtimeDir === "") return false;
	return existsSync(join(runtimeDir, "systemd", "private"));
}
/**
* Read this process's own systemd-service facts (Linux only).
*
* Every step is a read that fails on another platform, in a container, or
* under an init that is not systemd, and each failure answers "not a systemd
* service" instead of throwing: the route that reads this must keep answering
* 'manual' rather than turning a restart plan into a 500.
* @param env - the launch environment (INVOCATION_ID, XDG_RUNTIME_DIR).
* @param cgroupFile - the file carrying this process's cgroup (test seam).
* @returns the unit and scope, or undefined when this host is not a service.
*/
function readSystemdFacts(env = process.env, cgroupFile = "/proc/self/cgroup") {
	if (process.platform !== "linux") return void 0;
	try {
		const managerSocket = userManagerSocketExists(env);
		for (const line of readFileSync(cgroupFile, "utf8").split("\n")) {
			if (line.trim() === "") continue;
			const facts = parseSystemdFacts(line, env, managerSocket);
			if (facts !== void 0) return facts;
		}
		return;
	} catch {
		return;
	}
}
/**
* Environment marker a Desktop shell sets when it guarantees that a host which
* exits is replaced by a fresh host (rather than reported as stopped).
*
* The packaged Desktop shell owns the process tree but has no obligation to
* respawn it: the shipped shell in this repository's compat matrix answers a
* host exit with `desktop host stopped` and an error page. Stopping ourselves
* under such a shell turns the restart button into "kill the app", so the mode
* requires proof of the opposite behaviour.
*/
const SHELL_RESTART_CAPABILITY_ENV = "DSH_SHELL_RESTARTS_HOST";
/**
* Whether the launching shell promises to bring the host back after it exits.
* @param env - the environment the host was launched with.
* @returns true only for an opt-in marker value of `1`.
*/
function shellRestartIsSupported(env) {
	return env[SHELL_RESTART_CAPABILITY_ENV] === "1";
}
/** How long the helper waits for this process to disappear before giving up on the wait. */
const RESTART_WAIT_MS = 3e4;
/** Exit/interpreter arguments a relaunch must not repeat (they re-bind fixed ports). */
function isReusableExecArg(argument) {
	return !/^--(?:inspect|inspect-brk|inspect-port|debug|debug-brk)(?:=|$)/.test(argument);
}
/**
* Decide how a restart request is carried out.
* @param facts - the running process's launch facts.
* @returns the planned mode, with the relaunch command when one is used and
*   the systemd unit when systemd performs the restart.
*/
function planRestart(facts) {
	if (facts.desktop === true || facts.env.ELECTRON_RUN_AS_NODE === "1") return shellRestartIsSupported(facts.env) ? { mode: "shell" } : { mode: "manual" };
	if (facts.systemd?.scope === "user") return {
		mode: "systemd",
		unit: facts.systemd.unit
	};
	if (!facts.interactive) return { mode: "manual" };
	const script = facts.argv[0];
	if (script === void 0 || script === "") return { mode: "manual" };
	return {
		mode: "relaunch",
		command: {
			execPath: facts.execPath,
			argv: [
				...(facts.execArgv ?? []).filter(isReusableExecArg),
				script,
				...facts.argv.slice(1)
			],
			cwd: facts.cwd,
			env: facts.env
		}
	};
}
/** Absolute path of the relaunch journal this plugin appends to. */
function restartLogPath(home = dshHome()) {
	return join(home, "logs", "plugin-manager-restart.log");
}
/**
* The detached helper. It is passed as `node -e <source> <job-json>`, so it
* must stay dependency-free and single-file; the job carries no environment
* (the child inherits this helper's own).
*/
const RELAUNCH_HELPER = `
const fs = require('node:fs');
const cp = require('node:child_process');
const job = JSON.parse(process.argv[1]);
fs.mkdirSync(job.logDir, { recursive: true });
const log = (line) => { try { fs.appendFileSync(job.logPath, new Date().toISOString() + ' ' + line + '\\n'); } catch {} };
const fd = fs.openSync(job.logPath, 'a');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const launch = (attempt) => {
  if (attempt > 0) log('relaunch attempt ' + (attempt + 1));
  const child = cp.spawn(job.execPath, job.argv, { cwd: job.cwd, env: process.env, detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  let code = null;
  let spawnError = null;
  child.on('exit', (value) => { code = value; });
  child.on('error', (err) => { spawnError = err; log('relaunch spawn error: ' + err.message); });
  setTimeout(() => {
    if (code === null && spawnError === null) { log('relaunch started (pid ' + child.pid + ')'); fs.closeSync(fd); return; }
    if (attempt < 4) { log('relaunch failed (' + (spawnError === null ? 'exit ' + code : spawnError.message) + '); retrying'); launch(attempt + 1); return; }
    log('relaunch gave up after ' + (spawnError === null ? 'exit ' + code : spawnError.message));
    fs.closeSync(fd);
  }, 3000);
};
const waitFor = (deadline) => {
  if (!alive(job.parentPid) || Date.now() >= deadline) { setTimeout(() => launch(0), 300); return; }
  setTimeout(() => waitFor(deadline), 200);
};
waitFor(Date.now() + job.waitMs);
`;
/**
* Start the detached relaunch helper.
* @param command - the command line the replacement runs.
* @param logPath - journal the helper (and the replacement's output) appends to.
* @returns true when a helper process was actually created.
*/
function startRelaunchHelper(command, logPath = restartLogPath()) {
	const job = {
		parentPid: process.pid,
		execPath: command.execPath,
		argv: command.argv,
		cwd: command.cwd,
		logDir: dirname(logPath),
		logPath,
		waitMs: RESTART_WAIT_MS
	};
	try {
		mkdirSync(dirname(logPath), { recursive: true });
		const helper = spawn(command.execPath, [
			"-e",
			RELAUNCH_HELPER,
			JSON.stringify(job)
		], {
			cwd: command.cwd,
			env: command.env,
			detached: true,
			stdio: "ignore"
		});
		helper.unref();
		helper.on("error", (error) => {
			appendRestartLog(logPath, `helper spawn error: ${error.message}`);
		});
		return helper.pid !== void 0;
	} catch (error) {
		appendRestartLog(logPath, `helper failed: ${String(error)}`);
		return false;
	}
}
/** Append one line to the restart journal, ignoring a journal that cannot be written. */
function appendRestartLog(logPath, line) {
	try {
		appendFileSync(logPath, (/* @__PURE__ */ new Date()).toISOString() + " " + line + "\n");
	} catch {}
}
/** Node's `spawn` narrowed to the one overload this module uses. */
const spawnDetached = (executable, args, options) => spawn(executable, args, options);
/**
* Open the restart journal for appending, creating its directory.
* @param logPath - journal path.
* @returns the open descriptor, or undefined when the journal cannot be opened.
*/
function openRestartJournal(logPath) {
	try {
		mkdirSync(dirname(logPath), { recursive: true });
		return openSync(logPath, "a");
	} catch {
		return;
	}
}
/**
* Ask this user's systemd manager to restart one unit.
*
* `--no-block` returns as soon as the request is queued, so the caller is never
* held by a stop job it just started and the manager owns the rest. What the
* command itself says goes to the journal, and so does a deterministic non-zero
* exit code; a signal death is not, because it is the stop job this request
* queued (the note beside the exit handler spells that out). From here a
* refused request looks exactly like a queued one, and the journal is the only
* place that difference can be read. Nothing is thrown: by the time
* this runs the route has already answered 202, so an exception here would be
* an unhandled event in a host nobody is left watching.
* @param unit - the unit to restart.
* @param logPath - journal that records what the command said and how it ended.
* @param runtime - effect seams; the default spawns systemctl detached.
* @returns true when a systemctl process was actually created.
*/
function requestUnitRestart(unit, logPath = restartLogPath(), runtime = {}) {
	const request = `systemctl --user restart ${unit}`;
	const journal = openRestartJournal(logPath);
	try {
		const child = (runtime.spawn ?? spawnDetached)("systemctl", [
			"--user",
			"restart",
			"--no-block",
			unit
		], {
			detached: true,
			stdio: journal === void 0 ? "ignore" : [
				"ignore",
				journal,
				journal
			]
		});
		child.on("error", (error) => {
			appendRestartLog(logPath, `${request} failed: ${error.message}`);
		});
		child.on("exit", (code) => {
			if (code === null || code === 0) return;
			appendRestartLog(logPath, `${request} exited with code ${code}`);
		});
		child.unref();
		return child.pid !== void 0;
	} catch (error) {
		appendRestartLog(logPath, `${request} failed: ${String(error)}`);
		return false;
	} finally {
		if (journal !== void 0) try {
			closeSync(journal);
		} catch {}
	}
}
/**
* Carry out one restart plan.
* @param plan - the verdict from {@link planRestart}.
* @param runtime - effect seams; the defaults spawn the helper, ask systemd,
*   and exit.
* @returns the mode actually used: 'relaunch' degrades to 'manual' when the
* helper could not be started, so a process that cannot be replaced stays up.
* A systemd request goes out after the answer and is not awaited, so it keeps
* the mode it was planned with; a failed request is journaled, not reported.
*/
function performRestart(plan, runtime = {}) {
	if (plan.mode === "manual") return "manual";
	const schedule = runtime.schedule ?? ((run, delayMs) => {
		setTimeout(run, delayMs);
	});
	if (plan.mode === "systemd") {
		const unit = plan.unit;
		if (unit === void 0) return "manual";
		const requestUnit = runtime.requestUnit ?? ((target) => {
			requestUnitRestart(target);
		});
		schedule(() => {
			requestUnit(unit);
		}, 400);
		return "systemd";
	}
	const startHelper = runtime.startHelper ?? ((command) => startRelaunchHelper(command));
	const exit = runtime.exit ?? (() => {
		process.exit(0);
	});
	if (plan.mode === "relaunch") {
		if (plan.command === void 0 || !startHelper(plan.command)) return "manual";
	}
	schedule(exit, 400);
	return plan.mode;
}
//#endregion
//#region src/host/routes.ts
/** Route prefix the browser half mirrors. */
const GATEWAY_PREFIX = "/api/plugin-manager";
/** Registry timeout for one update check. */
const REGISTRY_TIMEOUT_MS = 3e4;
/** Deadline for one dsh --version probe. */
const VERSION_TIMEOUT_MS = 1e4;
/** Bounded capture of the version probe output, counted in bytes. */
const VERSION_MAX_OUTPUT_BYTES = 4096;
/** How many plugins one batch update may carry (a page's worth of installed plugins, not a queue). */
const MAX_BATCH_UPDATES = 50;
/** Grace period after SIGTERM before a stuck probe child is SIGKILLed. */
const VERSION_ESCALATION_TIMEOUT_MS = 5e3;
/** Successful probe freshness window before the host version is re-read. */
const VERSION_PROBE_TTL_MS = 5 * 6e4;
/** Minimum gap between failed version probes (avoids a spawn per request). */
const VERSION_PROBE_COOLDOWN_MS = 6e4;
/** Error text for a caught request or lifecycle failure. */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}
/** Append bounded probe output (bytes accumulate; one decode at read time). */
function captureProbe(chunk, buffer) {
	buffer.push(chunk);
}
/**
* Default registry manifest probe for npm packages: `/<name>/latest` returns
* the full latest-version manifest, so the `dsh` / `engines` compat metadata
* rides the same request as the version (no packument needed).
*/
async function fetchRegistryManifest(name) {
	const encoded = name.startsWith("@") ? name.replace("/", "%2F") : name;
	const response = await fetch(`https://registry.npmjs.org/${encoded}/latest`, withIdentityEncoding({ signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS) }));
	if (!response.ok) return void 0;
	const body = await response.json();
	if (typeof body.version !== "string") return void 0;
	return {
		version: body.version,
		dsh: body.dsh,
		engines: body.engines
	};
}
/**
* Read the running DSH host version out of the installation's own manifest.
*
* The launcher publishes the `@deepseek-ai/dsh` package.json it booted from on
* `profileContext.installAnchor`; that manifest's `version` is by construction
* the version of the DSH this host is running. It is the primary source because
* it is the only one a packaged Desktop install can answer: there the CLI is not
* on PATH, every `.bin` shim is stripped from the installer, and the private
* host package ships no `lib/bin.js` to run (issue #1819). A runtime that
* publishes no anchor (or one whose manifest cannot be read) falls through to
* {@link probeDshVersion}.
* @param installAnchor - the published anchor path, when there is one.
* @returns the running version, or undefined when it cannot be read.
*/
function readInstalledDshVersion(installAnchor) {
	if (installAnchor === void 0) return void 0;
	return readManifestVersion(installAnchor);
}
/**
* Read the running DSH host version through `dsh --version`.
*
* This is the FALLBACK source, used only when the installation's own manifest
* could not be read. It costs a subprocess and needs a CLI this host can reach,
* which a packaged Desktop host cannot: the launcher puts only `node` on its
* PATH, the installer strips every `node_modules/.bin`, and the private host
* package ships no `lib/bin.js` (issue #1819). Returns undefined when the
* binary is unavailable or the output is not a plain semver; callers treat an
* unknown host version as a fail-closed verdict for declared requirements
* (issue #754).
*/
async function probeDshVersion(cliAvailable) {
	if (!cliAvailable()) return void 0;
	const binary = findDshBinary();
	if (binary === null) return void 0;
	const output = createOutputCapture(VERSION_MAX_OUTPUT_BYTES);
	const child = spawnDsh(binary, ["--version"], process.env);
	child.stdout?.on("data", (chunk) => {
		captureProbe(chunk, output);
	});
	child.stderr?.on("data", (chunk) => {
		captureProbe(chunk, output);
	});
	let escalated;
	const timer = setTimeout(() => {
		child.kill();
		escalated = setTimeout(() => {
			child.kill("SIGKILL");
		}, VERSION_ESCALATION_TIMEOUT_MS);
	}, VERSION_TIMEOUT_MS);
	if (await new Promise((resolve) => {
		let settled = false;
		const finish = (value) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (escalated !== void 0) clearTimeout(escalated);
			resolve(value);
		};
		child.once("error", () => finish(null));
		child.once("close", finish);
	}) !== 0) return void 0;
	const version = output.read().trim().split(/\r?\n/, 1)[0]?.trim() ?? "";
	return parseDshVersion(version) === void 0 ? void 0 : version;
}
/** Whether a dependency spec is a direct npm-registry selector, not an alias or external source. */
function isDirectRegistrySpec(spec) {
	return !/^(?:link:|file:|git:|github:|git\+|https?:\/\/|npm:|workspace:|catalog:)/.test(spec);
}
/**
* The package name of a spec that names no version, or undefined when the
* caller already chose one.
*
* A scoped name's `@` opens the scope, so only a `@` after the scope counts as
* a version separator; every other separator form (`name@1.2.3`, `name@next`,
* `name@^1`) yields undefined and is passed through untouched.
* @param spec - the install spec the caller supplied.
* @returns the bare package name when the spec is unversioned.
*/
function barePackageName(spec) {
	if (spec === "") return void 0;
	return (spec.startsWith("@") ? spec.indexOf("@", 1) : spec.indexOf("@")) < 0 ? spec : void 0;
}
/**
* Build the gateway routes.
* @param deps - profile facts, the CLI gateway, and seams.
* @returns the web-server routes to register.
*/
function makeGatewayRoutes(deps) {
	const { facts, gateway } = deps;
	const fetchManifest = deps.fetchManifest ?? fetchRegistryManifest;
	/**
	* Cached host version: successful verdicts refresh after a TTL (the CLI update
	* path is the gateway itself, so a stale success is wrong long-term), failed
	* probes are retried after a cooldown instead of being cached forever, and
	* concurrent requests share one in-flight probe.
	*
	* The running installation's own manifest is read first. That is a local file
	* read with no process to spawn and nothing to fall out of date mid-run, so it
	* is re-read per resolution and never cached: a packaged Desktop host, where
	* the CLI fallback is unreachable, would otherwise spend its first request on
	* a probe that cannot succeed.
	*/
	let dshVersion;
	let dshVersionAt = 0;
	let dshVersionPending;
	const resolveDshVersion = () => {
		if (deps.dshVersion !== void 0) return deps.dshVersion();
		const installed = readInstalledDshVersion(deps.installAnchor);
		if (installed !== void 0) return Promise.resolve(installed);
		const now = Date.now();
		if (dshVersion !== void 0 && now - dshVersionAt < VERSION_PROBE_TTL_MS) return Promise.resolve(dshVersion);
		if (dshVersionAt !== 0 && now - dshVersionAt < VERSION_PROBE_COOLDOWN_MS) return Promise.resolve(void 0);
		if (dshVersionPending === void 0) {
			dshVersionAt = now;
			dshVersionPending = probeDshVersion(deps.cliAvailable).catch(() => void 0).then((version) => {
				dshVersionPending = void 0;
				if (version !== void 0) {
					dshVersion = version;
					dshVersionAt = now;
				}
				return version;
			});
		}
		return dshVersionPending;
	};
	/**
	* Compat verdict for one declared requirement, plus the running version the
	* verdict was made from. Unverified (unknown host, malformed host output, a
	* range node-semver rejects) is incompatible so an update can never run
	* against a runtime we cannot prove compatible (issue #754); only absent
	* metadata keeps the update fail-open.
	*
	* `hostVersion` is reported only for a verdict that really compared the
	* running version and lost it. Its absence is the wire's way of saying "this
	* declaration could not be checked", which is what the browser reads to tell
	* "your DSH is too old" from "we could not verify" (issues #1819 and #1899):
	* a blocked row with no version must never be described as below the
	* minimum, because nothing was compared.
	*/
	const compatibleVerdict = async (requiresDsh) => {
		const hostVersion = await resolveDshVersion();
		if (hostVersion === void 0) return { compatible: false };
		const compatibility = evaluateDshCompatibility(hostVersion, requiresDsh);
		if (compatibility.verdict === "unverifiable") return { compatible: false };
		return {
			hostVersion,
			compatible: compatibility.verdict === "satisfied"
		};
	};
	/** Wrap a handler with the loopback fence and JSON error reporting. */
	const guard = (handler) => async (req, res) => {
		if (!isLoopbackRequest(req)) {
			writeJson(res, 403, {
				ok: false,
				error: "forbidden: loopback-only"
			});
			return;
		}
		try {
			await handler(req, res);
		} catch (error) {
			writeJson(res, 500, { error: messageOf(error) });
		}
	};
	const listHandler = async (_req, res) => {
		const patchText = await readPatchText(facts.patchPath);
		writeJson(res, 200, { plugins: (await snapshotGateway(facts, patchText)).plugins });
	};
	const installHandler = async (req, res) => {
		const spec = (await readJsonBody(req, {
			maxBytes: 64 * 1024,
			objectOnly: true
		}) ?? {})["spec"];
		if (typeof spec !== "string" || spec.trim() === "") {
			writeJson(res, 400, { error: "plugin-manager: install needs a spec" });
			return;
		}
		const unsafeSpec = unsafeSpecReason(spec.trim());
		if (unsafeSpec !== void 0) {
			writeJson(res, 400, { error: unsafeSpec });
			return;
		}
		if (!deps.cliAvailable() && !gateway.usesNativeWriter()) {
			writeJson(res, 500, { error: "plugin-manager: dsh CLI not found on PATH" });
			return;
		}
		let installSpec = spec.trim();
		const name = barePackageName(installSpec);
		if (name !== void 0 && isDirectRegistrySpec(installSpec)) {
			const manifest = await fetchManifest(name).catch(() => void 0);
			if (manifest?.version !== void 0 && manifest.version !== "") {
				const pinned = `${name}@${manifest.version}`;
				const unsafePinned = unsafeSpecReason(pinned);
				if (unsafePinned !== void 0) {
					writeJson(res, 400, { error: unsafePinned });
					return;
				}
				installSpec = pinned;
			}
		}
		writeJson(res, 200, gateway.install(installSpec));
	};
	/**
	* Resolve one update request against the live profile: the exact version to
	* install, the migration it needs instead, or the refusal that stops it.
	*
	* Every answer the update route gives before a job exists — not installed, not
	* a direct registry plugin, unresolvable version, already at it, a DSH minimum
	* this host does not satisfy — is produced here, so the single update and the
	* batch resolve a row by exactly the same rules. A batch turns a refusal into
	* that row's answer instead of dropping the whole run.
	* @param target - the installed package name.
	*/
	const planUpdate = async (target) => {
		const patchText = await readPatchText(facts.patchPath);
		const row = (await snapshotGateway(facts, patchText)).plugins.find((plugin) => plugin.id === target);
		if (row === void 0) return {
			status: 404,
			error: `plugin-manager: plugin ${target} is not installed`
		};
		const migration = legacyMigrationFor(target);
		if (migration !== void 0) {
			const targetManifest = await fetchManifest(migration.to).catch(() => void 0);
			if (targetManifest === void 0 || targetManifest.version === "") return {
				status: 502,
				error: `plugin-manager: cannot resolve the migration target ${migration.to}`
			};
			const targetSpec = targetSpecForLegacy(row.source.spec, targetManifest.version);
			if (targetSpec === void 0) return {
				status: 400,
				error: `plugin-manager: cannot derive the migration target spec for ${target}`
			};
			const unsafeTarget = unsafeSpecReason(targetSpec);
			if (unsafeTarget !== void 0) return {
				status: 400,
				error: unsafeTarget
			};
			const requiresDsh = dshRequirementOf(targetManifest);
			if (requiresDsh !== void 0) {
				const { hostVersion, compatible } = await compatibleVerdict(requiresDsh);
				if (!compatible) return {
					status: 412,
					error: hostVersion === void 0 ? `plugin-manager: cannot verify the running DSH version for ${migration.to} against the declared requirement ${requiresDsh}; check the declaration and the DSH runtime before migrating` : `plugin-manager: ${migration.to} requires DSH ${requiresDsh} (current DSH ${hostVersion}); upgrade DSH before migrating`
				};
			}
			return {
				status: 200,
				kind: "migrate",
				targetId: migration.to,
				targetVersion: targetManifest.version,
				targetSpec
			};
		}
		if (row.source.kind !== "npm" || !isDirectRegistrySpec(row.source.spec)) return {
			status: 400,
			error: `plugin-manager: ${target} is not a direct npm registry plugin`
		};
		const manifest = await fetchManifest(target).catch(() => void 0);
		if (manifest === void 0) return {
			status: 502,
			error: `plugin-manager: cannot resolve the latest version for ${target}`
		};
		const latest = manifest.version;
		if (latest === "") return {
			status: 502,
			error: `plugin-manager: cannot resolve the latest version for ${target}`
		};
		const unsafeLatest = unsafeSpecReason(`${target}@${latest}`);
		if (unsafeLatest !== void 0) return {
			status: 502,
			error: unsafeLatest
		};
		if (row.version === latest && !gateway.lastUpdateFailed(target, latest)) return {
			status: 409,
			error: `plugin-manager: ${target} is already at ${latest}`
		};
		const requiresDsh = dshRequirementOf(manifest);
		if (requiresDsh !== void 0) {
			const { hostVersion, compatible } = await compatibleVerdict(requiresDsh);
			if (!compatible) return {
				status: 412,
				error: hostVersion === void 0 ? `plugin-manager: cannot verify the running DSH version for ${target} against the declared requirement ${requiresDsh}; check the declaration and the DSH runtime before updating` : `plugin-manager: ${target} requires DSH ${requiresDsh} (current DSH ${hostVersion}); upgrade DSH before updating`
			};
		}
		return {
			status: 200,
			kind: "update",
			version: latest
		};
	};
	const updateHandler = async (req, res) => {
		const id = (await readJsonBody(req, {
			maxBytes: 64 * 1024,
			objectOnly: true
		}) ?? {})["id"];
		if (typeof id !== "string" || id.trim() === "") {
			writeJson(res, 400, { error: "plugin-manager: update needs an id" });
			return;
		}
		const target = id.trim();
		const unsafe = unsafeSpecReason(target);
		if (unsafe !== void 0) {
			writeJson(res, 400, { error: unsafe });
			return;
		}
		if (!deps.cliAvailable() && !gateway.usesNativeWriter()) {
			writeJson(res, 500, { error: "plugin-manager: dsh CLI not found on PATH" });
			return;
		}
		const outcome = await gateway.withMutationLock(async () => {
			const plan = await planUpdate(target);
			if ("error" in plan) return plan;
			return plan.kind === "migrate" ? {
				status: plan.status,
				job: gateway.migrate(target, plan.targetId, plan.targetVersion, plan.targetSpec)
			} : {
				status: plan.status,
				job: gateway.update(target, plan.version)
			};
		});
		if ("error" in outcome) {
			writeJson(res, outcome.status, { error: outcome.error });
			return;
		}
		writeJson(res, outcome.status, outcome.job);
	};
	/**
	* Apply every listed plugin update in one run.
	*
	* The official manager updates one bundle at a time and the CLI adds one spec
	* at a time, so the batch is this gateway's sequence over that single-plugin
	* primitive: one job, one mutation-lock slot, one poll, and one ledger of rows.
	* Each id is resolved here first, exactly as a single update is, and a row that
	* cannot be resolved is carried into the job as its own answer rather than
	* failing the request — one plugin already at its newest version must not stop
	* the eight behind it.
	*/
	const updatesHandler = async (req, res) => {
		const listed = (await readJsonBody(req, {
			maxBytes: 64 * 1024,
			objectOnly: true
		}) ?? {})["ids"];
		if (!Array.isArray(listed) || listed.length === 0) {
			writeJson(res, 400, { error: "plugin-manager: updates needs a non-empty ids array" });
			return;
		}
		if (listed.length > MAX_BATCH_UPDATES) {
			writeJson(res, 400, { error: `plugin-manager: updates accepts at most ${String(MAX_BATCH_UPDATES)} ids` });
			return;
		}
		const targets = [];
		for (const value of listed) {
			if (typeof value !== "string" || value.trim() === "") {
				writeJson(res, 400, { error: "plugin-manager: updates needs string ids" });
				return;
			}
			const target = value.trim();
			const unsafe = unsafeSpecReason(target);
			if (unsafe !== void 0) {
				writeJson(res, 400, { error: unsafe });
				return;
			}
			if (!targets.includes(target)) targets.push(target);
		}
		if (!deps.cliAvailable() && !gateway.usesNativeWriter()) {
			writeJson(res, 500, { error: "plugin-manager: dsh CLI not found on PATH" });
			return;
		}
		const entries = await gateway.withMutationLock(async () => {
			const plan = [];
			for (const target of targets) {
				const row = await planUpdate(target);
				if ("error" in row) plan.push({
					kind: "refused",
					id: target,
					error: row.error
				});
				else if (row.kind === "migrate") plan.push({
					kind: "migrate",
					id: target,
					targetId: row.targetId,
					targetVersion: row.targetVersion,
					targetSpec: row.targetSpec
				});
				else plan.push({
					kind: "apply",
					id: target,
					version: row.version
				});
			}
			return plan;
		});
		writeJson(res, 200, gateway.updateAll(entries));
	};
	const removeHandler = async (req, res) => {
		const id = (await readJsonBody(req, {
			maxBytes: 64 * 1024,
			objectOnly: true
		}) ?? {})["id"];
		if (typeof id !== "string" || id.trim() === "") {
			writeJson(res, 400, { error: "plugin-manager: remove needs an id" });
			return;
		}
		const unsafeId = unsafeSpecReason(id.trim());
		if (unsafeId !== void 0) {
			writeJson(res, 400, { error: unsafeId });
			return;
		}
		if (!deps.cliAvailable() && !gateway.usesNativeWriter()) {
			writeJson(res, 500, { error: "plugin-manager: dsh CLI not found on PATH" });
			return;
		}
		writeJson(res, 200, gateway.remove(id.trim()));
	};
	const statusHandler = async (req, res) => {
		const jobId = new URL(req.url ?? "/", "http://localhost").searchParams.get("job");
		if (jobId === null) {
			writeJson(res, 400, { error: "plugin-manager: status needs a job id" });
			return;
		}
		const job = gateway.status(jobId);
		if (job === void 0) {
			writeJson(res, 404, { error: "plugin-manager: unknown job" });
			return;
		}
		writeJson(res, 200, { job });
	};
	const setEnabledHandler = async (req, res) => {
		const body = await readJsonBody(req, {
			maxBytes: 64 * 1024,
			objectOnly: true
		}) ?? {};
		const id = body["id"];
		const enabled = body["enabled"];
		if (typeof id !== "string" || id.trim() === "" || typeof enabled !== "boolean") {
			writeJson(res, 400, { error: "plugin-manager: set-enabled needs an id and a boolean enabled" });
			return;
		}
		const target = id.trim();
		const unsafeTarget = unsafeSpecReason(target);
		if (unsafeTarget !== void 0) {
			writeJson(res, 400, { error: unsafeTarget });
			return;
		}
		const outcome = await gateway.withMutationLock(async () => {
			const patchText = await readPatchText(facts.patchPath);
			const manifest = await readProfileManifest(facts.packageJsonPath);
			let ownerName = target;
			let entries;
			if (manifest.dependencies[target] !== void 0) entries = await claimedEntryRowsOf(facts, target);
			else {
				const owner = await findRowOwner(facts, Object.keys(manifest.dependencies), target);
				if (owner === void 0) return { error: `plugin-manager: plugin ${target} is not installed` };
				if (!enabled && LOCKED_ENTRY_IDS.has(target)) return { error: `plugin-manager: row ${target} is required by this manager and cannot be disabled` };
				ownerName = owner.packageName;
				entries = [owner.row];
			}
			let next = patchText;
			for (const entry of entries) {
				const entryEnabled = enabled || LOCKED_ENTRY_IDS.has(entry.id);
				next = setRowEnabled(next, facts.patchPath, entry.id, entry.name, entryEnabled, entry.baseEnabled);
			}
			if (next !== patchText) await runDetached(() => new Promise((resolve, reject) => {
				setImmediate(() => {
					writePatchAtomic(facts.patchPath, next).then(resolve, reject);
				});
			}));
			const plugin = (await snapshotGateway(facts, next)).plugins.find((item) => item.id === ownerName);
			return plugin === void 0 ? { error: `plugin-manager: plugin ${ownerName} is not installed` } : { plugin };
		});
		if ("error" in outcome) {
			writeJson(res, 404, { error: outcome.error });
			return;
		}
		writeJson(res, 200, { plugin: outcome.plugin });
	};
	const failuresHandler = async (_req, res) => {
		writeJson(res, 200, {
			items: [],
			pluginRoot: facts.profileDir,
			safeMode: false
		});
	};
	let modePromise;
	const probeOfficialChannels = () => {
		const binary = findDshBinary();
		if (binary === null) return Promise.resolve(false);
		return detectOfficialChannels(binary, facts.profileName);
	};
	const modeHandler = async (_req, res) => {
		if (modePromise === void 0) if (facts.desktop) modePromise = Promise.resolve({ official: null });
		else modePromise = (deps.officialChannels ?? probeOfficialChannels)().then((official) => ({ official })).catch(() => ({ official: false }));
		writeJson(res, 200, await modePromise);
	};
	const checkUpdatesHandler = async (_req, res) => {
		const patchText = await readPatchText(facts.patchPath);
		const snapshot = await snapshotGateway(facts, patchText);
		const updates = [];
		for (const plugin of snapshot.plugins) {
			const migration = legacyMigrationFor(plugin.id);
			if (migration !== void 0) {
				const targetManifest = await fetchManifest(migration.to).catch(() => void 0);
				if (targetManifest === void 0 || targetManifest.version === "") continue;
				const update = {
					id: plugin.id,
					current: plugin.version,
					latest: targetManifest.version,
					kind: "migrate",
					target: migration.to,
					targetVersion: targetManifest.version
				};
				const requiresDsh = dshRequirementOf(targetManifest);
				if (requiresDsh !== void 0) {
					update.requiresDsh = requiresDsh;
					const verdict = await compatibleVerdict(requiresDsh);
					update.compatible = verdict.compatible;
					if (verdict.hostVersion !== void 0) update.hostVersion = verdict.hostVersion;
				}
				updates.push(update);
				continue;
			}
			if (plugin.source.kind !== "npm" || !isDirectRegistrySpec(plugin.source.spec)) continue;
			const manifest = await fetchManifest(plugin.id).catch(() => void 0);
			if (manifest === void 0 || manifest.version === plugin.version) continue;
			const update = {
				id: plugin.id,
				current: plugin.version,
				latest: manifest.version
			};
			const requiresDsh = dshRequirementOf(manifest);
			if (requiresDsh !== void 0) {
				update.requiresDsh = requiresDsh;
				const verdict = await compatibleVerdict(requiresDsh);
				update.compatible = verdict.compatible;
				if (verdict.hostVersion !== void 0) update.hostVersion = verdict.hostVersion;
			}
			updates.push(update);
		}
		writeJson(res, 200, { updates });
	};
	/**
	* The running process's own launch facts, read once per request: the desktop
	* verdict comes from the profile facts (packaged Desktop launcher), the
	* systemd facts from this process's own cgroup and environment, the rest from
	* this process.
	*/
	const liveRestartFacts = () => ({
		desktop: facts.desktop,
		env: process.env,
		execPath: process.execPath,
		argv: process.argv.slice(1),
		execArgv: process.execArgv,
		cwd: process.cwd(),
		interactive: process.stdin.isTTY === true || process.stdout.isTTY === true,
		systemd: readSystemdFacts()
	});
	/**
	* Restart the host so an applied plugin update is loaded. The route answers
	* with the mode it actually used (see host/restart.ts): 'relaunch' when this
	* process re-executes itself, 'shell' when the packaged Desktop shell owns
	* the process tree and runs its own restart, 'systemd' when this host is a
	* systemd user service that asks its own unit to restart it, 'manual' when
	* none of these is safe. A systemd plan also names the unit it would restart.
	*/
	const restartHandler = async (req, res) => {
		const plan = planRestart((deps.restartFacts ?? liveRestartFacts)());
		if (req.method === "GET" || req.method === "HEAD") {
			writeJson(res, 200, { restart: {
				mode: plan.mode,
				...plan.unit === void 0 ? {} : { unit: plan.unit }
			} });
			return;
		}
		if (req.method !== "POST") {
			writeJson(res, 405, { error: "plugin-manager: restart needs GET (plan) or POST (execute)" });
			return;
		}
		writeJson(res, 202, { restart: { mode: performRestart(plan, deps.restartRuntime ?? {}) } });
	};
	return [
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/list`,
			handler: guard(listHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/install`,
			handler: guard(installHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/update`,
			handler: guard(updateHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/updates`,
			handler: guard(updatesHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/remove`,
			handler: guard(removeHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/status`,
			handler: guard(statusHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/set-enabled`,
			handler: guard(setEnabledHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/failures`,
			handler: guard(failuresHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/mode`,
			handler: guard(modeHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/check-updates`,
			handler: guard(checkUpdatesHandler)
		},
		{
			kind: "exact",
			path: `${GATEWAY_PREFIX}/restart`,
			handler: guard(restartHandler)
		}
	];
}
//#endregion
//#region src/index.ts
/**
* Stable cordis plugin name (matches this package's own cordis.patch.yml
* insert id). It must not repeat an id another bundle already claims: the
* loader keeps one entry per id, so a shared id would also give two host
* halves one cordis plugin name.
*/
const name = "ui-plugin-manager-update-check";
/** Services the gateway needs — the web server seam. */
const inject = ["webServer"];
/** Apply the host half (once per process). */
const apply = mountOnce("@linxin666/dsh-client-ui-plugin-manager", applyImpl);
/**
* The launched profile the official runtime publishes on the host context
* (`profileContext`, `{ name, dir, patchPath, ... }`). The packaged Desktop
* launcher boots "desktop" through `runProfile()` with neither a `--profile`
* flag nor a DSH_PROFILE variable, so this service is the only launcher fact
* that names the running profile there; a CLI-booted host keeps resolving from
* argv and the environment exactly as before. It is an OPTIONAL read, not an
* injected dependency: hosts without the service simply fall through.
* @param ctx - host plugin context.
* @returns the published facts, or undefined when the host publishes none.
*/
function launchedProfile(ctx) {
	const facts = ctx.get("profileContext");
	return facts === void 0 || facts === null ? void 0 : facts;
}
/**
* The official in-process plugin manager, when the running host mounts one.
* `@deepseek-ai/dsh-plugin-manager` registers itself as the `pluginManager`
* service (a TypertRemoteService, which is an ordinary Cordis Service under
* that key); this is the same writer the official Plugins page drives, read here
* as a contract observation rather than an import — the repository builds
* against the official SDK's public packages, and this package must keep
* running when a host mounts no manager at all. Only an application-owned
* profile uses it (see CliGateway), because there the CLI refuses the profile.
* @param ctx - host plugin context.
* @returns the manager, or undefined when the host publishes none.
*/
function officialManager(ctx) {
	const manager = ctx.get("pluginManager");
	return manager === void 0 || manager === null ? void 0 : manager;
}
function applyImpl(ctx) {
	let facts;
	const launched = launchedProfile(ctx);
	try {
		facts = resolveProfile(process.argv, process.env, launched);
	} catch (error) {
		console.error("[plugin-manager]", error instanceof Error ? error.message : String(error));
		return;
	}
	if (!profileExists(facts.profileDir)) return;
	const gateway = new CliGateway(facts, process.env, { nativeManager: () => officialManager(ctx) });
	const cliAvailable = () => findDshBinary() !== null;
	const installAnchor = launchedInstallAnchor(launched);
	ctx.effect(() => {
		const disposers = makeGatewayRoutes({
			facts,
			gateway,
			cliAvailable,
			installAnchor
		}).map((route) => ctx.webServer.register(route));
		return () => {
			for (const dispose of disposers) dispose();
		};
	}, "plugin-manager: gateway routes");
	ctx.effect(() => {
		const timer = setTimeout(() => {
			gateway.repairProfileRowNames().then((repaired) => {
				if (repaired.length === 0) return;
				console.warn("[plugin-manager] 已修复 profile 中失效的行名：" + repaired.map((row) => `${row.id}（${row.from} → ${row.to}）`).join("、"));
			}).catch((error) => {
				console.error("[plugin-manager] profile 行名修复失败：" + (error instanceof Error ? error.message : String(error)));
			});
		}, 1500);
		return () => {
			clearTimeout(timer);
		};
	}, "plugin-manager: stale row name repair");
}
//#endregion
export { apply, inject, name };
