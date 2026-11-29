window.__ModuleLoader__.load({
	id: "@linxin666/dsh-client-ui-plugin-manager",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom_client = require("react-dom/client");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region src/core/version.ts
		const MINIMUM_RANGE_PATTERN = /^>=\s*(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
		/**
		* The bare minimum version for display: strips the `>=` operator (and an
		* optional leading `v`) from a declared requirement so UI copy that already
		* contains the comparison operator renders `0.1.1-rc.1` instead of
		* `>= >=0.1.1-rc.1`. Every other range form renders unchanged — the browser
		* half does not evaluate a range (the host does, in `../host/dsh-compat.ts`),
		* so it must not pull a range parser into the client bundle to shorten copy.
		* @param minimum - the declared minimum range.
		* @returns the version portion for display.
		*/
		function displayMinimumVersion(minimum) {
			const match = MINIMUM_RANGE_PATTERN.exec(minimum.trim());
			return match === null ? minimum.trim() : match[1].replace(/^v/, "");
		}
		//#endregion
		//#region \0dsh-css:packages/dsh-plugin-manager/src/client/plugin-manager.module.css.mjs
		const css = ".ZsMDKq_section{max-width:760px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:10px;display:flex}.ZsMDKq_title{margin:0;font-size:13px;font-weight:600;line-height:20px}.ZsMDKq_notice{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:8px;flex-direction:column;gap:8px;padding:16px;display:flex}.ZsMDKq_notice p{color:var(--dsw-alias-label-secondary);margin:0}.ZsMDKq_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px}.ZsMDKq_actionRow{flex-wrap:wrap;align-items:center;gap:10px;display:flex}.ZsMDKq_button{font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px);color:var(--dsw-alias-label-primary);background:0 0;padding:5px 12px;font-size:12.5px;line-height:18px}.ZsMDKq_button:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}.ZsMDKq_button:disabled{cursor:default;opacity:.55}.ZsMDKq_button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.ZsMDKq_primary{color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-primary-fill);border-color:var(--dsw-alias-button-primary-fill)}.ZsMDKq_primary:hover:enabled{background:var(--dsw-alias-button-primary-hover);border-color:var(--dsw-alias-button-primary-hover)}.ZsMDKq_latest{color:var(--dsw-alias-state-business-primary);font-size:12px}.ZsMDKq_compatHint{color:var(--dsw-alias-label-tertiary);font-size:12px}.ZsMDKq_compatBlocked{color:var(--dsw-alias-label-danger);font-size:12px}.ZsMDKq_ok{color:var(--dsw-alias-state-success-primary);margin:0;font-size:12px}.ZsMDKq_error{color:var(--dsw-alias-label-danger);word-break:break-word;margin:0;font-size:12px}.ZsMDKq_progressRow{flex-direction:column;gap:6px;display:flex}.ZsMDKq_progressTrack{background:var(--dsw-alias-bg-layer-2);border-radius:3px;height:6px;overflow:hidden}.ZsMDKq_progressBar{transform-origin:0;width:100%;height:100%;transform:scaleX(var(--plugin-manager-progress,0));background:var(--dsw-alias-state-business-primary);transition:transform .2s}.ZsMDKq_progressBar[data-indeterminate=true]{width:40%;animation:1.2s ease-in-out infinite ZsMDKq_pluginManagerIndeterminate;transform:none}@keyframes ZsMDKq_pluginManagerIndeterminate{0%{transform:translate(-100%)}to{transform:translate(250%)}}@media (prefers-reduced-motion:reduce){.ZsMDKq_progressBar{transition:none}.ZsMDKq_progressBar[data-indeterminate=true]{width:40%;animation:none;transform:none}}.ZsMDKq_restartRow{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-brand);border-radius:8px;padding:10px 12px}.ZsMDKq_restartRow p{color:var(--dsw-alias-brand-primary);margin:0}.ZsMDKq_mount{align-self:center;margin-left:auto;position:relative}.ZsMDKq_toolbar{color:var(--dsw-alias-label-primary);align-items:center;gap:8px;font-size:12.5px;line-height:18px;display:flex;position:relative}.ZsMDKq_toolbarButton{font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px);color:var(--dsw-alias-label-primary);background:0 0;padding:3px 10px}.ZsMDKq_toolbarButton:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}.ZsMDKq_toolbarButton:disabled{cursor:default;opacity:.55}.ZsMDKq_toolbarButton:focus-visible,.ZsMDKq_toolbarSummary:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.ZsMDKq_toolbarSummary{font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border:0;padding:3px 2px}.ZsMDKq_toolbarSummary:hover{color:var(--dsw-alias-label-primary)}.ZsMDKq_toolbarHint{max-width:320px;color:var(--dsw-alias-label-tertiary)}.ZsMDKq_panel{z-index:40;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);width:max-content;min-width:260px;max-width:min(440px,60vw);max-height:320px;box-shadow:var(--dsw-shadow-lv3,0 8px 24px #00000024);text-align:left;border-radius:10px;flex-direction:column;gap:8px;padding:12px;display:flex;position:absolute;top:calc(100% + 6px);right:0;overflow:auto}.ZsMDKq_panelActions{justify-content:flex-end;gap:8px;display:flex}.ZsMDKq_panelList{flex-direction:column;gap:6px;margin:0;padding:0;list-style:none;display:flex}.ZsMDKq_panelRow{flex-wrap:wrap;align-items:baseline;gap:6px;display:flex}.ZsMDKq_panelName{font-family:var(--dsw-font-mono,ui-monospace, SFMono-Regular, Menlo, monospace);word-break:break-all;font-size:12px}.ZsMDKq_panelVersion{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;font-size:12px}.ZsMDKq_restartRequired{flex-direction:column;gap:4px;margin:0;padding:0;list-style:none;display:flex}.ZsMDKq_restartRequiredLine{color:var(--dsw-alias-label-secondary);font-size:12px}.ZsMDKq_builtinMount{min-width:0}.ZsMDKq_builtinGroup{min-width:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:8px;display:flex}.ZsMDKq_builtinHead{align-items:center;gap:8px;min-width:0;display:flex}.ZsMDKq_builtinTitle{min-width:0;margin:0;font-size:14px;font-weight:500;line-height:22px}.ZsMDKq_builtinCount{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;flex:none;font-size:12px;line-height:18px}.ZsMDKq_builtinScope{font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;border:0;flex:none;margin-inline-start:auto;padding:3px 2px;font-size:12px;line-height:18px}.ZsMDKq_builtinScope:hover{color:var(--dsw-alias-label-primary)}.ZsMDKq_builtinScope:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.ZsMDKq_builtinList{flex-direction:column;gap:2px;margin:0;padding:0;list-style:none;display:flex}.ZsMDKq_builtinRow{border-bottom:.5px solid var(--dsw-alias-border-l2);align-items:flex-start;gap:12px;min-width:0;padding:12px 2px;display:flex}.ZsMDKq_builtinRow:last-child{border-bottom:0}.ZsMDKq_builtinMain{flex-direction:column;flex:1;gap:2px;min-width:0;display:flex}.ZsMDKq_builtinName{overflow-wrap:anywhere;font-size:13px;line-height:20px}.ZsMDKq_builtinModule{font-family:var(--dsw-font-mono,ui-monospace, SFMono-Regular, Menlo, monospace);color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.ZsMDKq_builtinOwner{color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.ZsMDKq_builtinReason{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.ZsMDKq_presetGroup{border-top:.5px solid var(--dsw-alias-border-l2);flex-direction:column;gap:6px;min-width:0;padding-top:12px;display:flex}.ZsMDKq_presetTitle{margin:0;font-size:13px;font-weight:500;line-height:20px}.ZsMDKq_presetList{flex-direction:column;gap:6px;margin:0;padding:0;list-style:none;display:flex}.ZsMDKq_presetCard{flex-direction:column;gap:2px;min-width:0;display:flex}.ZsMDKq_presetHead{align-items:baseline;gap:6px;min-width:0;display:flex}.ZsMDKq_presetName{overflow-wrap:anywhere;font-size:13px;line-height:20px}.ZsMDKq_presetTag{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.ZsMDKq_presetRows{flex-direction:column;gap:2px;margin:0;padding:0 0 0 12px;list-style:none;display:flex}.ZsMDKq_presetRow{align-items:baseline;gap:8px;min-width:0;font-size:12px;line-height:18px;display:flex}.ZsMDKq_presetRowName{font-family:var(--dsw-font-mono,ui-monospace, SFMono-Regular, Menlo, monospace);color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.ZsMDKq_presetRowState{color:var(--dsw-alias-label-tertiary);flex:none}";
		const tagId = "@linxin666/dsh-client-ui-plugin-manager/packages/dsh-plugin-manager/src/client/plugin-manager.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@linxin666/dsh-client-ui-plugin-manager";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var plugin_manager_module_css_default = {
			"actionRow": "ZsMDKq_actionRow",
			"builtinCount": "ZsMDKq_builtinCount",
			"builtinGroup": "ZsMDKq_builtinGroup",
			"builtinHead": "ZsMDKq_builtinHead",
			"builtinList": "ZsMDKq_builtinList",
			"builtinMain": "ZsMDKq_builtinMain",
			"builtinModule": "ZsMDKq_builtinModule",
			"builtinMount": "ZsMDKq_builtinMount",
			"builtinName": "ZsMDKq_builtinName",
			"builtinOwner": "ZsMDKq_builtinOwner",
			"builtinReason": "ZsMDKq_builtinReason",
			"builtinRow": "ZsMDKq_builtinRow",
			"builtinScope": "ZsMDKq_builtinScope",
			"builtinTitle": "ZsMDKq_builtinTitle",
			"button": "ZsMDKq_button",
			"compatBlocked": "ZsMDKq_compatBlocked",
			"compatHint": "ZsMDKq_compatHint",
			"error": "ZsMDKq_error",
			"hint": "ZsMDKq_hint",
			"latest": "ZsMDKq_latest",
			"mount": "ZsMDKq_mount",
			"notice": "ZsMDKq_notice",
			"ok": "ZsMDKq_ok",
			"panel": "ZsMDKq_panel",
			"panelActions": "ZsMDKq_panelActions",
			"panelList": "ZsMDKq_panelList",
			"panelName": "ZsMDKq_panelName",
			"panelRow": "ZsMDKq_panelRow",
			"panelVersion": "ZsMDKq_panelVersion",
			"pluginManagerIndeterminate": "ZsMDKq_pluginManagerIndeterminate",
			"presetCard": "ZsMDKq_presetCard",
			"presetGroup": "ZsMDKq_presetGroup",
			"presetHead": "ZsMDKq_presetHead",
			"presetList": "ZsMDKq_presetList",
			"presetName": "ZsMDKq_presetName",
			"presetRow": "ZsMDKq_presetRow",
			"presetRowName": "ZsMDKq_presetRowName",
			"presetRowState": "ZsMDKq_presetRowState",
			"presetRows": "ZsMDKq_presetRows",
			"presetTag": "ZsMDKq_presetTag",
			"presetTitle": "ZsMDKq_presetTitle",
			"primary": "ZsMDKq_primary",
			"progressBar": "ZsMDKq_progressBar",
			"progressRow": "ZsMDKq_progressRow",
			"progressTrack": "ZsMDKq_progressTrack",
			"restartRequired": "ZsMDKq_restartRequired",
			"restartRequiredLine": "ZsMDKq_restartRequiredLine",
			"restartRow": "ZsMDKq_restartRow",
			"section": "ZsMDKq_section",
			"title": "ZsMDKq_title",
			"toolbar": "ZsMDKq_toolbar",
			"toolbarButton": "ZsMDKq_toolbarButton",
			"toolbarHint": "ZsMDKq_toolbarHint",
			"toolbarSummary": "ZsMDKq_toolbarSummary"
		};
		//#endregion
		//#region src/client/PluginUpdatePatch.tsx
		/**
		* The check-for-updates patch contributed to the official Plugins page.
		*
		* This package used to own a "Plugin manager" tab inside the Plugins settings
		* section (`settings.plugins.tab`). Installing, uninstalling, enabling and
		* disabling moved to the official plugin manager page long ago, and the tab's
		* remaining half (read-only inventory, install-conflict ledger, boot-failure
		* repair conversation, safe-mode banner) is UI no official page renders. It is
		* gone; the one capability the official page still lacks is comparing an
		* installed plugin against its registry source.
		*
		* So this package now contributes exactly that, into the seat the official
		* Plugins page declares for contributed sections (`plugins.detail.section`,
		* a root-scope list rendered on every bundle / row / official-plugin page with
		* the page's `subject`). The official page owns the page chrome; this entry
		* renders one compact block, only on an installed bundle's page, drawing only
		* a plain button and its own section so it carries no dependency on the
		* official primitives bundle.
		* @module @linxin666/dsh-client-ui-plugin-manager/client
		*/
		/**
		* The custom property carrying the determinate fraction (0 to 1). The bar is a
		* full-width element the stylesheet scales along its own axis, so a progress
		* tick repaints one compositor property instead of re-laying-out the row.
		*/
		const PROGRESS_VARIABLE = "--plugin-manager-progress";
		/** Error text for a caught request or lifecycle failure. */
		function messageOf$1(error) {
			if (error instanceof AggregateError) {
				const details = error.errors.map(messageOf$1).join("; ");
				return details === "" ? error.message : `${error.message}: ${details}`;
			}
			return error instanceof Error ? error.message : String(error);
		}
		/** Localized label for one install phase, with percent when the download has one. */
		function progressLabel(progress, t) {
			if (progress.stage === "write") return t("writing");
			return progress.percent === void 0 ? t("downloading") : t("downloadingPercent", { percent: String(progress.percent) });
		}
		/**
		* Read the gate state out of one wire row.
		* @param item - the update row, or undefined when no check has answered yet.
		* @returns `open` when nothing blocks the update, otherwise the reason it is
		* held back: `below-minimum` only when the host compared a version it read,
		* `unverified` when it could not make that comparison.
		*/
		function dshGateOf(item) {
			if (item?.compatible !== false) return "open";
			return item.hostVersion === void 0 ? "unverified" : "below-minimum";
		}
		/**
		* The update block on one official Plugins page: one check action, the verdict
		* for this page's bundle, and the update action it unlocks. The check is
		* explicit rather than automatic because one check reads every installed
		* plugin's registry manifest; a page visit must not fan that out.
		*/
		function PluginUpdatePatch(props) {
			const { t, subject, isLoopback, checkUpdates, update, status } = props;
			const [checked, setChecked] = (0, react.useState)(false);
			const [found, setFound] = (0, react.useState)(void 0);
			const [busy, setBusy] = (0, react.useState)(void 0);
			const [error, setError] = (0, react.useState)(void 0);
			const [progress, setProgress] = (0, react.useState)({
				kind: "idle",
				stage: "fetch"
			});
			const [dirty, setDirty] = (0, react.useState)(false);
			/** Version the update landed on when this process cannot load it without a restart. */
			const [restartRequired, setRestartRequired] = (0, react.useState)(void 0);
			/** Synchronous in-flight mirror of `busy`: the render guard alone lets a click and an Enter land in the same frame and double-fire. */
			const busyRef = (0, react.useRef)(false);
			const name = subject.kind === "bundle" ? subject.pkg.name : void 0;
			const installed = subject.kind === "bundle" && subject.pkg.installed;
			/** Poll update progress while an update is in flight. */
			(0, react.useEffect)(() => {
				if (busy !== "update") {
					setProgress({
						kind: "idle",
						stage: "fetch"
					});
					return;
				}
				let stopped = false;
				let timer;
				const tick = (delay) => {
					timer = setTimeout(() => {
						status().then((snapshot) => {
							if (!stopped && snapshot !== void 0) {
								setProgress(snapshot);
								tick(400);
							}
						}).catch(() => {});
					}, delay);
				};
				tick(100);
				return () => {
					stopped = true;
					if (timer !== void 0) clearTimeout(timer);
				};
			}, [busy, status]);
			if (name === void 0 || !installed) return null;
			const onCheck = () => {
				if (busyRef.current) return;
				busyRef.current = true;
				setBusy("check");
				setError(void 0);
				checkUpdates().then((items) => {
					setFound(items.find((item) => item.id === name));
					setChecked(true);
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf$1(reason) }));
				}).finally(() => {
					busyRef.current = false;
					setBusy(void 0);
				});
			};
			const onUpdate = () => {
				if (busyRef.current || found === void 0) return;
				busyRef.current = true;
				setBusy("update");
				setError(void 0);
				update(found.id).then((result) => {
					setFound(void 0);
					setChecked(false);
					setDirty(true);
					setRestartRequired(result.restartRequired.length > 0 ? result.plugin.version : void 0);
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf$1(reason) }));
				}).finally(() => {
					busyRef.current = false;
					setBusy(void 0);
				});
			};
			if (!isLoopback) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: plugin_manager_module_css_default.notice,
				"data-update-patch": true,
				"data-state": "local-only",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("localOnlyTitle") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("localOnlyBody") })]
			});
			const requiresDsh = found?.requiresDsh;
			const gate = dshGateOf(found);
			const blocked = gate !== "open";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: plugin_manager_module_css_default.section,
				"data-update-patch": true,
				"aria-busy": busy !== void 0,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: plugin_manager_module_css_default.title,
						children: t("updateSection")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: plugin_manager_module_css_default.actionRow,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: plugin_manager_module_css_default.button,
								disabled: busy !== void 0,
								onClick: onCheck,
								children: busy === "check" ? t("checking") : t("checkUpdates")
							}),
							checked && found === void 0 && busy === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.ok,
								children: t("noUpdates")
							}),
							found !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: plugin_manager_module_css_default.latest,
								"data-update-latest": found.latest,
								children: t("latest", { version: found.latest })
							}),
							found !== void 0 && (requiresDsh !== void 0 || blocked) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: blocked ? plugin_manager_module_css_default.compatBlocked : plugin_manager_module_css_default.compatHint,
								"data-update-compat": blocked ? "blocked" : "ok",
								"data-update-compat-reason": blocked ? gate : void 0,
								children: requiresDsh !== void 0 ? t(gate === "open" ? "updateRequiresDsh" : gate === "unverified" ? "updateUnverifiedDsh" : "updateBlockedDsh", { min: displayMinimumVersion(requiresDsh) }) : t("updateUnverifiedDshUnknownRange")
							}),
							found !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${plugin_manager_module_css_default.button} ${plugin_manager_module_css_default.primary}`,
								disabled: busy !== void 0 || blocked,
								onClick: onUpdate,
								children: busy === "update" ? t("updating") : t("update")
							})
						]
					}),
					busy === "update" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: plugin_manager_module_css_default.progressRow,
						role: "status",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: plugin_manager_module_css_default.progressTrack,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: plugin_manager_module_css_default.progressBar,
								style: progress.percent === void 0 ? void 0 : { [PROGRESS_VARIABLE]: String(progress.percent / 100) },
								"data-indeterminate": progress.percent === void 0 ? "true" : void 0,
								"data-update-progress": progress.percent === void 0 ? "indeterminate" : "determinate"
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: plugin_manager_module_css_default.hint,
							children: progressLabel(progress, t)
						})]
					}),
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.error,
						role: "alert",
						"data-update-error": true,
						children: error
					}),
					restartRequired !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: plugin_manager_module_css_default.restartRow,
						"data-update-restart-required": "yes",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("updateRestartRequired", { version: restartRequired }) })
					}) : dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: plugin_manager_module_css_default.restartRow,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("restartHint") })
					})
				]
			});
		}
		//#endregion
		//#region src/client/body-mutations.ts
		/** Cross-bundle registry key; `Symbol.for` so every module copy agrees. */
		const HUB_KEY = Symbol.for("dsh-web.body-mutation-hub");
		const INVALIDATION_ONLY = Symbol.for("dsh-web.body-mutation-invalidation");
		function needsRecords(subscribers) {
			for (const listener of subscribers) if (!listener[INVALIDATION_ONLY]) return true;
			return false;
		}
		/**
		* Subscribe to a coalesced DOM re-check without retaining mutation records.
		* The marked wrapper also works with an older hub, which delivers records
		* that it simply ignores until a page reload picks up the updated hub.
		*/
		function subscribeBodyInvalidations(subscriber) {
			const listener = () => {
				subscriber();
			};
			listener[INVALIDATION_ONLY] = true;
			return subscribeBodyMutations(listener);
		}
		/**
		* Subscribe to body-level childList mutations.
		* @param subscriber - called at most once per animation frame with the records
		*   collected since the previous flush; must be safe to run repeatedly.
		* @returns the disposer removing this subscriber (and the observer when it was
		*   the last one).
		*/
		function subscribeBodyMutations(subscriber) {
			if (typeof globalThis === "undefined" || typeof document === "undefined") return () => {};
			if (typeof MutationObserver !== "function") return () => {};
			const registry = globalThis;
			let hub = registry[HUB_KEY];
			if (hub === void 0) {
				const subscribers = /* @__PURE__ */ new Set();
				const created = {
					observer: void 0,
					subscribers,
					pending: [],
					scheduled: false
				};
				const flush = () => {
					created.frame = void 0;
					created.scheduled = false;
					const batch = created.pending;
					created.pending = [];
					for (const listener of [...subscribers]) {
						if (!subscribers.has(listener)) continue;
						try {
							listener(batch);
						} catch {}
					}
				};
				const schedule = () => {
					if (created.scheduled) return;
					created.scheduled = true;
					if (typeof requestAnimationFrame === "function") created.frame = requestAnimationFrame(flush);
					else flush();
				};
				created.observer = new MutationObserver((records) => {
					if (needsRecords(subscribers)) for (const record of records) created.pending.push(record);
					schedule();
				});
				created.observer.observe(document.body ?? document.documentElement, {
					childList: true,
					subtree: true
				});
				registry[HUB_KEY] = created;
				hub = created;
			}
			const active = hub;
			active.subscribers.add(subscriber);
			let subscribed = true;
			return () => {
				if (!subscribed) return;
				subscribed = false;
				active.subscribers.delete(subscriber);
				if (!needsRecords(active.subscribers)) active.pending = [];
				if (active.subscribers.size === 0 && registry[HUB_KEY] === active) {
					active.observer.disconnect();
					if (active.frame !== void 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(active.frame);
					active.frame = void 0;
					active.pending = [];
					active.scheduled = false;
					delete registry[HUB_KEY];
				}
			};
		}
		//#endregion
		//#region src/core/builtin.ts
		/**
		* Select the built-in group's two scopes in one pass: every Loader entry, the
		* ones no installed bundle contributes, and which bundle contributes the rest.
		*
		* The default scope is the subtraction the group shipped with; the wider scope is
		* the same rows plus the ones a bundle's patch inserts, each named after that
		* bundle — the reason a reader meets them again on the bundle's own page.
		* @param inventory - the Loader snapshot.
		* @param bundles - every installed bundle, or undefined when `listBundles()`
		*   failed; both scopes then list every entry and the group says so.
		* @param plugins - the manager's plugin rows, or undefined when that read
		*   failed; an unread row is reported as `unknown` rather than guessed writable.
		* @returns both scopes, the ownership map behind them, and the roster state.
		*/
		function selectBuiltinEntries(inventory, bundles, plugins) {
			const owners = /* @__PURE__ */ new Map();
			for (const bundle of bundles ?? []) {
				if (bundle.installed === false) continue;
				for (const row of bundle.rows ?? []) if (row.entryId !== void 0 && !owners.has(row.entryId)) owners.set(row.entryId, bundle.name ?? "");
			}
			const writability = /* @__PURE__ */ new Map();
			for (const plugin of plugins ?? []) writability.set(plugin.entryId, plugin.readOnlyReason ?? "writable");
			const allRows = inventory.entries.map((entry) => {
				const shared = {
					entryId: entry.entryId,
					moduleName: entry.moduleName,
					meta: entry.meta,
					enabled: entry.enabled,
					write: writability.get(entry.entryId) ?? "unknown"
				};
				const ownedBy = owners.get(entry.entryId);
				return ownedBy === void 0 ? shared : {
					...shared,
					ownedBy
				};
			});
			return {
				rows: allRows.filter((row) => row.ownedBy === void 0),
				allRows,
				owners,
				bundles: bundles === void 0 ? "unconfirmed" : "confirmed"
			};
		}
		/**
		* Read one `remote.<namespace>` answer.
		*
		* The API gateway wraps every namespace result as `{ ok, value | error }`, and a
		* carrier that hands the bare value back must not be mistaken for a failure —
		* so an object is treated as an envelope only when its `ok` really is a boolean,
		* and anything else passes through as the value itself.
		* @param raw - the resolved answer, exactly as the namespace returned it.
		* @returns the unwrapped value, or the envelope's error code.
		*/
		function readRemoteAnswer(raw) {
			if (typeof raw === "object" && raw !== null && typeof raw.ok === "boolean") {
				const envelope = raw;
				if (envelope.ok) return {
					ok: true,
					value: envelope.value
				};
				return {
					ok: false,
					code: envelope.error?.code
				};
			}
			return {
				ok: true,
				value: raw
			};
		}
		/**
		* Read one `setPluginEnabled` answer.
		*
		* The official manager folds a refusal into the resolved result
		* (`application: 'failed'` with an `error.code`) instead of rejecting, so a
		* resolved promise is not a success. Both answer shapes are accepted because
		* the gateway's envelope and the bare `ChangeResult` are the same call seen
		* through two carriers.
		* @param raw - the resolved answer.
		* @returns the outcome the switch should show.
		*/
		function readChangeResult(raw) {
			const answer = readRemoteAnswer(raw);
			if (!answer.ok) return {
				ok: false,
				code: answer.code ?? "operation-error"
			};
			const result = answer.value;
			const application = result?.application;
			if (application === void 0) return {
				ok: false,
				code: "operation-error"
			};
			if (application === "failed" || application === "cancelled") return {
				ok: false,
				code: result.error?.code ?? application
			};
			return {
				ok: true,
				application,
				restartReason: result.restartReason
			};
		}
		//#endregion
		//#region src/client/BuiltinPlugins.tsx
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
		/** Which refusal code reads as which sentence. */
		const REFUSAL_KEYS = {
			"management-required": "builtinReasonManagementRequired",
			"unaddressable": "builtinReasonUnaddressable"
		};
		/** Which restart reason reads as which sentence. */
		const RESTART_KEYS = {
			"no-hmr": "builtinRestartNoHmr",
			"package-moved": "builtinRestartPackageMoved",
			"host-module": "builtinRestartHostModule",
			"unmanaged-plugin": "builtinRestartUnmanagedPlugin",
			"module-comparison": "builtinRestartModuleComparison"
		};
		/**
		* The one reason a failure this component could not name may show: the manager's
		* own generic code. A caught exception keeps its message out of the interface —
		* a host diagnostic can carry an absolute path — and is logged instead.
		*/
		const FALLBACK_CODE = "operation-error";
		/** Log one caught failure where a developer can read it, naming what failed. */
		function warnFailure(what, error) {
			console.warn(`plugin-manager: ${what}`, error);
		}
		/**
		* What one refusal code reads as. A code this package has no sentence for is
		* shown as the code itself: the manager named it, and a guessed sentence would
		* be worse than the name it gave.
		*/
		function refusalText(code, t) {
			const key = REFUSAL_KEYS[code];
			return key === void 0 ? code : t(key);
		}
		/** Why a row's switch is locked, in the reader's language. */
		function writeReason(write, t) {
			if (write === "writable") return "";
			if (write === "unknown") return t("builtinReasonUnknown");
			return refusalText(write, t);
		}
		/** Why a write needs a restart, in the reader's language. */
		function restartReason(reason, t) {
			if (reason === void 0) return t("builtinRestartUnnamed");
			const key = RESTART_KEYS[reason];
			return key === void 0 ? t("builtinRestartUnnamed") : t(key);
		}
		/** One row's display title, falling back to the module it names. */
		function rowTitle(row, resolveText) {
			const title = row.meta?.title;
			if (title === void 0) return row.moduleName;
			const resolved = resolveText(title);
			return resolved === "" ? row.moduleName : resolved;
		}
		/** One preset row's state, as the composition reports it. */
		function presetRowState(row) {
			if (row.enabled === "conditional") return "conditional";
			return row.enabled ? "on" : "off";
		}
		/** One preset row's state text; a conditional row names its own expression. */
		function presetRowText(row, t) {
			if (row.enabled === "conditional") return row.condition === void 0 ? t("presetRowConditionalUnnamed") : t("presetRowConditional", { condition: row.condition });
			return row.enabled ? t("presetRowOn") : t("presetRowOff");
		}
		/**
		* Read one manager list, treating a refused or failed read as unknown. A row
		* whose writability could not be read is shown locked, never writable.
		*/
		async function readList(read) {
			try {
				const answer = readRemoteAnswer(await read());
				if (!answer.ok) return void 0;
				return Array.isArray(answer.value) ? answer.value : void 0;
			} catch (error) {
				warnFailure("built-in group list read failed", error);
				return;
			}
		}
		/**
		* Whether an inventory answer is really a snapshot. The namespace hands back
		* `entries`; anything else — a bare null, an envelope with no value, a value
		* whose entries is not a list — is a failure this group reports rather than one
		* it walks into.
		*/
		function isInventory(value) {
			return typeof value === "object" && value !== null && Array.isArray(value.entries);
		}
		/**
		* Read the whole group: the Loader snapshot, then the two manager lists that
		* decide which entries are built-in and which of them can be written.
		* @param remote - the sampled official faces.
		* @returns the group's state; a read this deployment cannot serve stays a state,
		*   never an exception.
		*/
		async function readGroup(remote) {
			const inventoryFace = remote.inventory;
			if (inventoryFace === null) return { kind: "unavailable" };
			try {
				const answer = readRemoteAnswer(await inventoryFace.list());
				if (!answer.ok) return {
					kind: "failed",
					code: answer.code ?? FALLBACK_CODE
				};
				if (!isInventory(answer.value)) return {
					kind: "failed",
					code: FALLBACK_CODE
				};
				const inventory = answer.value;
				const manager = remote.manager;
				const [plugins, bundles] = await Promise.all([manager === null ? Promise.resolve(void 0) : readList(() => manager.listPlugins()), manager === null ? Promise.resolve(void 0) : readList(() => manager.listBundles())]);
				const selection = selectBuiltinEntries(inventory, bundles, plugins);
				return {
					kind: "ready",
					rows: selection.rows,
					allRows: selection.allRows,
					bundles: selection.bundles,
					presets: Array.isArray(inventory.agentPresets) ? inventory.agentPresets : []
				};
			} catch (error) {
				warnFailure("built-in group read failed", error);
				return {
					kind: "failed",
					code: FALLBACK_CODE
				};
			}
		}
		/**
		* The group itself. All state is local: the page around it owns the plugin list,
		* and the Loader is the only truth this component reports.
		*/
		function BuiltinPlugins(props) {
			const { t, remote, resolveText } = props;
			const [state, setState] = (0, react.useState)({ kind: "loading" });
			/** Bumped after an accepted write, so the group reads the Loader again. */
			const [reload, setReload] = (0, react.useState)(0);
			/** The one write in flight, mirrored into the switches before the re-read. */
			const [pending, setPending] = (0, react.useState)(void 0);
			/** Synchronous in-flight mirror: two clicks can land in one frame. */
			const writingRef = (0, react.useRef)(false);
			const [notice, setNotice] = (0, react.useState)(void 0);
			(0, react.useEffect)(() => {
				let live = true;
				readGroup(remote).then((state) => {
					if (live) setState(state);
				});
				return () => {
					live = false;
				};
			}, [remote, reload]);
			/**
			* Which scope the list shows. Switching it only picks between the two sets the
			* last read already answered with: it never reads again and never touches a
			* row's enablement, so a reader can widen the list without the Loader moving.
			*/
			const [scope, setScope] = (0, react.useState)("default");
			const listId = (0, react.useId)();
			const ready = state.kind === "ready" ? state : void 0;
			const rows = ready === void 0 ? [] : scope === "all" ? ready.allRows : ready.rows;
			/** Rows the default scope leaves out: what the scope control would add. */
			const ownedCount = ready === void 0 ? 0 : ready.allRows.length - ready.rows.length;
			const presets = ready === void 0 ? [] : ready.presets;
			/**
			* The visible label of each row: its name, and the line under it — the module, or
			* the entry id when the name already is that module. Two rows carrying the same
			* pair read identically, which is the only case where the row has to say which
			* entry it is; a title two rows share is exactly that case, and so is a module
			* several rows name. Counted over the list on screen, so each scope answers for
			* itself and switching scope neither reads nor writes anything.
			*/
			const labels = /* @__PURE__ */ new Map();
			const labelCounts = /* @__PURE__ */ new Map();
			for (const row of rows) {
				const title = rowTitle(row, resolveText);
				const label = `${title}\u0000${title === row.moduleName ? row.entryId : row.moduleName}`;
				labels.set(row.entryId, label);
				labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
			}
			/** Whether this row's visible labels are shared with another row on screen. */
			const collides = (entryId) => (labelCounts.get(labels.get(entryId) ?? "") ?? 0) > 1;
			/**
			* Ask the official manager to enable or disable one row, then re-read. The
			* switch moves first and comes back on a refusal, so what it shows afterwards
			* is the answer this deployment gave rather than the click that produced it.
			*/
			const toggle = (row, next) => {
				const manager = remote.manager;
				if (manager === null || row.write !== "writable" || writingRef.current) return;
				writingRef.current = true;
				setPending({
					entryId: row.entryId,
					enabled: next
				});
				setNotice(void 0);
				(async () => {
					let outcome;
					try {
						outcome = readChangeResult(await manager.setPluginEnabled(row.entryId, next));
					} catch (error) {
						warnFailure("built-in group write failed", error);
						outcome = {
							ok: false,
							code: FALLBACK_CODE
						};
					}
					writingRef.current = false;
					setPending(void 0);
					if (!outcome.ok) {
						setNotice({
							tone: "error",
							text: t(next ? "builtinFailedEnable" : "builtinFailedDisable", { reason: refusalText(outcome.code, t) })
						});
						return;
					}
					setNotice(outcome.application === "restart-required" ? {
						tone: "note",
						text: t("builtinRestartRequired", { reason: restartReason(outcome.restartReason, t) })
					} : outcome.application === "overridden" ? {
						tone: "note",
						text: t("builtinOverridden", { name: rowTitle(row, resolveText) })
					} : void 0);
					setReload((token) => token + 1);
				})();
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: plugin_manager_module_css_default.builtinGroup,
				"data-dsh-plugin": "plugin-manager",
				"data-dsh-part": "builtin-group",
				"data-builtin-state": state.kind,
				"data-builtin-bundles": state.kind === "ready" ? state.bundles : void 0,
				"data-builtin-scope": scope,
				"aria-busy": state.kind === "loading",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: plugin_manager_module_css_default.builtinHead,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								className: plugin_manager_module_css_default.builtinTitle,
								children: t("builtinGroup")
							}),
							ready !== void 0 && ready.bundles === "confirmed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: plugin_manager_module_css_default.builtinCount,
								"data-builtin-count": rows.length,
								children: rows.length
							}),
							ownedCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: plugin_manager_module_css_default.builtinScope,
								"data-dsh-part": "builtin-scope",
								"aria-expanded": scope === "all",
								"aria-controls": listId,
								onClick: () => {
									setScope(scope === "all" ? "default" : "all");
								},
								children: t(scope === "all" ? "builtinScopeCollapse" : "builtinScopeExpand", { count: String(ownedCount) })
							})
						]
					}),
					state.kind === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.hint,
						role: "status",
						children: t("builtinReading")
					}),
					state.kind === "unavailable" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.hint,
						children: t("builtinUnavailable")
					}),
					state.kind === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.error,
						role: "alert",
						children: t("builtinFailed", { reason: state.code })
					}),
					state.kind === "ready" && state.bundles === "unconfirmed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.hint,
						"data-builtin-unconfirmed": true,
						children: t("builtinUnconfirmed")
					}),
					notice !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: notice.tone === "error" ? plugin_manager_module_css_default.error : plugin_manager_module_css_default.hint,
						role: notice.tone === "error" ? "alert" : "status",
						"data-dsh-part": "builtin-notice",
						"data-notice-tone": notice.tone,
						children: notice.text
					}),
					ready !== void 0 && rows.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: plugin_manager_module_css_default.hint,
						children: t("builtinEmpty")
					}),
					rows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: plugin_manager_module_css_default.builtinList,
						id: listId,
						children: rows.map((row) => {
							const title = rowTitle(row, resolveText);
							const reason = writeReason(row.write, t);
							const locked = row.write !== "writable";
							const checked = pending?.entryId === row.entryId ? pending.enabled : row.enabled;
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
								className: plugin_manager_module_css_default.builtinRow,
								"data-dsh-part": "builtin-row",
								"data-entry-id": row.entryId,
								"data-write": row.write,
								"data-owned-by": row.ownedBy,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: plugin_manager_module_css_default.builtinMain,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.builtinName,
											children: title
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.builtinModule,
											children: title === row.moduleName ? row.entryId : row.moduleName
										}),
										collides(row.entryId) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.builtinModule,
											"data-entry-revealed": row.entryId,
											children: row.entryId
										}),
										row.ownedBy !== void 0 && row.ownedBy !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.builtinOwner,
											"data-dsh-part": "builtin-owner",
											children: t("builtinOwnedBy", { name: row.ownedBy })
										}),
										locked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.builtinReason,
											children: reason
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
									checked,
									label: t("builtinToggle", { name: title }),
									disabled: locked || pending !== void 0 || remote.manager === null,
									...locked ? { title: reason } : {},
									onChange: (next) => {
										toggle(row, next);
									}
								})]
							}, row.entryId);
						})
					}),
					presets.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: plugin_manager_module_css_default.presetGroup,
						"data-dsh-part": "preset-group",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
							className: plugin_manager_module_css_default.presetTitle,
							children: t("presetGroup")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: plugin_manager_module_css_default.presetList,
							children: presets.map((preset) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
								className: plugin_manager_module_css_default.presetCard,
								"data-dsh-part": "preset",
								"data-preset-id": preset.id,
								"data-default": preset.isDefault ? "yes" : "no",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: plugin_manager_module_css_default.presetHead,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: plugin_manager_module_css_default.presetName,
										children: preset.name ?? preset.id
									}), preset.isDefault && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: plugin_manager_module_css_default.presetTag,
										children: t("presetDefault")
									})]
								}), preset.broken === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
									className: plugin_manager_module_css_default.presetRows,
									children: preset.rows.map((row, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
										className: plugin_manager_module_css_default.presetRow,
										"data-dsh-part": "preset-row",
										"data-preset-state": presetRowState(row),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.presetRowName,
											children: row.moduleName
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: plugin_manager_module_css_default.presetRowState,
											children: presetRowText(row, t)
										})]
									}, row.entryId ?? `${preset.id}:${String(index)}`))
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: plugin_manager_module_css_default.hint,
									children: t("presetBroken", { reason: preset.broken })
								})]
							}, preset.id))
						})]
					})
				]
			});
		}
		/**
		* The official page's installed panel, when the list view is mounted.
		* @returns the element the group belongs after, or undefined off the list view.
		*/
		function builtinGroupSeat() {
			const panel = document.querySelector("[data-plugin-panel]")?.querySelector("[data-plugin-group=\"bundles\"]")?.parentElement;
			return panel instanceof HTMLElement ? panel : void 0;
		}
		/**
		* Mount the built-in plugin group after the installed panel.
		* @param options - props factory and the optional locale subscription.
		* @returns disposer removing the container, its observers and its React root.
		*/
		function mountBuiltinPluginGroup(options) {
			if (typeof document === "undefined") return () => {};
			if (document.querySelector("[data-dsh-plugin-manager-builtin]") !== null) return () => {};
			const container = document.createElement("div");
			container.setAttribute("data-dsh-plugin-manager-builtin", "");
			container.className = plugin_manager_module_css_default.builtinMount;
			const root = (0, react_dom_client.createRoot)(container);
			const render = () => {
				root.render((0, react.createElement)(BuiltinPlugins, options.props()));
			};
			render();
			/**
			* Keep the container immediately after the installed panel; detach while the
			* list is away. React owns the page's children and appends its own blocks
			* (a failure notice among them) after that panel, so the anchor is the
			* panel's next sibling rather than the panel's last child.
			*/
			const place = () => {
				const seat = builtinGroupSeat();
				if (seat === void 0) {
					container.remove();
					return;
				}
				if (container.previousElementSibling !== seat) seat.after(container);
			};
			place();
			const unsubscribeBody = subscribeBodyInvalidations(place);
			const unsubscribeLocale = options.subscribe === void 0 ? (() => {}) : options.subscribe(render);
			return () => {
				unsubscribeBody();
				unsubscribeLocale();
				root.unmount();
				container.remove();
			};
		}
		//#endregion
		//#region src/client/native-faces.ts
		let snapshot = {
			version: 0,
			inventory: null,
			manager: null
		};
		const listeners = /* @__PURE__ */ new Set();
		/**
		* Merge one face change into the snapshot and notify subscribers. `version`
		* always moves, so a consumer that keys its read on it re-reads after a swap.
		* @param patch - the faces to replace; an omitted face keeps its current value.
		*/
		function patchRemote(patch) {
			snapshot = {
				version: snapshot.version + 1,
				inventory: patch.inventory === void 0 ? snapshot.inventory : patch.inventory,
				manager: patch.manager === void 0 ? snapshot.manager : patch.manager
			};
			for (const listener of [...listeners]) try {
				listener();
			} catch {}
		}
		/** The current snapshot (stable reference between changes). */
		function getRemoteSnapshot() {
			return snapshot;
		}
		/**
		* Subscribe to snapshot changes.
		* @param listener - called after every face swap or forwarded change event.
		* @returns the unsubscribe function.
		*/
		function subscribeRemote(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
		/**
		* Bridge the official faces into the snapshot. Uses `ctx.inject` (not the
		* plugin's module-level inject array) so each face stays optional.
		* @param ctx - the client context the plugin runs in.
		*/
		function bridgeRemoteNamespaces(ctx) {
			ctx.inject(["remote.pluginInventory"], (inner) => {
				inner.effect(() => {
					patchRemote({ inventory: inner.get("remote.pluginInventory") ?? null });
					return () => {
						patchRemote({ inventory: null });
					};
				}, "plugin-manager: built-in group inventory face");
			});
			ctx.inject(["remote.pluginManager"], (inner) => {
				inner.effect(() => {
					patchRemote({ manager: inner.get("remote.pluginManager") ?? null });
					return () => {
						patchRemote({ manager: null });
					};
				}, "plugin-manager: built-in group manager face");
			});
			ctx.inject(["remote"], (inner) => {
				inner.effect(() => {
					const remote = inner.get("remote");
					let off;
					try {
						off = remote?.$on?.("plugin-manager/changed", () => {
							patchRemote({});
						});
					} catch {}
					return () => {
						off?.();
					};
				}, "plugin-manager: built-in group change feed");
			});
		}
		//#endregion
		//#region src/core/updates.ts
		/** The npm scope DSH's own packages are published under. */
		const OFFICIAL_SCOPE = "@deepseek-ai/";
		/** Whether a package id is a third-party plugin rather than a DSH-shipped one. */
		function isThirdPartyPlugin(id) {
			return !id.startsWith(OFFICIAL_SCOPE);
		}
		/** The third-party update rows, in host order. */
		function thirdPartyUpdates(items) {
			return items.filter((item) => isThirdPartyPlugin(item.id));
		}
		/** Whether the running DSH host satisfies the row's declared minimum. */
		function isUpdateApplicable(item) {
			return item.compatible !== false;
		}
		/** The third-party rows this runtime can actually apply. */
		function applicableUpdates(items) {
			return thirdPartyUpdates(items).filter(isUpdateApplicable);
		}
		//#endregion
		//#region src/client/PluginListToolbar.tsx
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
		/** Error text for a caught request or lifecycle failure. */
		function messageOf(error) {
			if (error instanceof AggregateError) {
				const details = error.errors.map(messageOf).join("; ");
				return details === "" ? error.message : `${error.message}: ${details}`;
			}
			return error instanceof Error ? error.message : String(error);
		}
		/**
		* The consequence confirming produces, in the reader's language. It states
		* what the host will actually do, so a systemd plan names the unit that goes
		* down and comes back.
		*/
		function planCopy(plan, t) {
			if (plan?.mode === "systemd") return t("restartPlanSystemd", { unit: plan.unit });
			if (plan?.mode === "shell") return t("restartPlanShell");
			if (plan?.mode === "manual") return t("restartPlanManual");
			return t("restartPlanRelaunch");
		}
		/**
		* The toolbar itself. All state is local: the page around it owns the plugin
		* list, and a restart tears this component down anyway.
		*/
		function PluginListToolbar(props) {
			const { t, isLoopback, checkUpdates, updateAll, restartPlan, restart } = props;
			const [phase, setPhase] = (0, react.useState)("idle");
			const [checked, setChecked] = (0, react.useState)(false);
			/** Every third-party row the last check reported, including the applied ones. */
			const [rows, setRows] = (0, react.useState)([]);
			const [applied, setApplied] = (0, react.useState)([]);
			/**
			* Updates this run applied whose new version the running host has not loaded,
			* with the version that landed. They stay in `applied` — the update did go
			* through — and are listed as needing a restart instead of leaving the panel
			* claiming a plain success.
			*/
			const [restartRequired, setRestartRequired] = (0, react.useState)([]);
			/**
			* Rows the last run could not apply, with the host's reason. They stay in
			* `rows` — the user has to see which plugin is stuck and why, beside the
			* version it is stuck on — and only the whole-call failure reaches `error`.
			*/
			const [failures, setFailures] = (0, react.useState)([]);
			const [cursor, setCursor] = (0, react.useState)(void 0);
			const [error, setError] = (0, react.useState)(void 0);
			const [panel, setPanel] = (0, react.useState)("none");
			/** How the host says it would restart, read before the confirmation is shown. */
			const [plan, setPlan] = (0, react.useState)(void 0);
			const [restartMode, setRestartMode] = (0, react.useState)(void 0);
			/** Synchronous in-flight mirror of the phase: a click and a keypress can land in one frame. */
			const busyRef = (0, react.useRef)(false);
			const pending = applicableUpdates(rows);
			/** Close the flyout on Escape, the shell's own dismissal gesture. */
			(0, react.useEffect)(() => {
				if (panel === "none") return;
				const onKey = (event) => {
					if (event.key === "Escape") setPanel("none");
				};
				window.addEventListener("keydown", onKey);
				return () => {
					window.removeEventListener("keydown", onKey);
				};
			}, [panel]);
			const onCheck = () => {
				if (busyRef.current) return;
				busyRef.current = true;
				setPhase("checking");
				setError(void 0);
				setRestartMode(void 0);
				checkUpdates().then((items) => {
					const thirdParty = thirdPartyUpdates(items);
					setRows(thirdParty);
					setApplied([]);
					setRestartRequired([]);
					setFailures([]);
					setChecked(true);
					setPanel("list");
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf(reason) }));
					setPanel("list");
				}).finally(() => {
					busyRef.current = false;
					setPhase("idle");
				});
			};
			const onUpdateAll = () => {
				if (busyRef.current) return;
				const queue = applicableUpdates(rows);
				if (queue.length === 0) return;
				busyRef.current = true;
				setPhase("updating");
				setError(void 0);
				setFailures([]);
				updateAll(queue.map((row) => row.id), (row) => {
					setCursor({
						name: row.id,
						index: row.index,
						total: row.total
					});
				}).then((result) => {
					const landed = new Set(result.applied.map((row) => row.id));
					const restart = result.applied.filter((row) => row.restartRequired === true).map((row) => ({
						id: row.id,
						version: row.landed ?? ""
					}));
					setApplied((current) => [...current, ...result.applied.map((row) => row.id)]);
					setRestartRequired((current) => [...current, ...restart]);
					setFailures(result.failed.map((row) => ({
						id: row.id,
						error: row.error ?? t("updateFailedUnknown")
					})));
					setRows((current) => current.filter((item) => !landed.has(item.id)));
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf(reason) }));
				}).finally(() => {
					setCursor(void 0);
					busyRef.current = false;
					setPhase("idle");
				});
			};
			/** Ask the host how it would restart, then show the confirmation that matches. */
			const onAskRestart = () => {
				if (busyRef.current) return;
				busyRef.current = true;
				setError(void 0);
				restartPlan().then((answer) => {
					setPlan(answer);
					setPanel("restart");
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf(reason) }));
					setPanel("list");
				}).finally(() => {
					busyRef.current = false;
				});
			};
			const onRestart = () => {
				if (busyRef.current) return;
				busyRef.current = true;
				setError(void 0);
				restart().then((mode) => {
					setRestartMode(mode);
					setPlan(void 0);
					setPanel("none");
				}).catch((reason) => {
					setError(t("failed", { reason: messageOf(reason) }));
				}).finally(() => {
					busyRef.current = false;
				});
			};
			const shellProps = {
				"data-dsh-plugin": "plugin-manager",
				"data-dsh-part": "update-toolbar",
				"data-update-toolbar": true
			};
			if (!isLoopback) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: plugin_manager_module_css_default.toolbar,
				...shellProps,
				"data-state": "local-only",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: plugin_manager_module_css_default.toolbarButton,
					disabled: true,
					title: t("localOnlyBody"),
					children: t("checkUpdates")
				})
			});
			const busy = phase !== "idle";
			/**
			* The host leaves once the route accepts a relaunch or a systemd restart:
			* both replace this process, so the action is spent and reads as in progress.
			*/
			const hostLeaves = restartMode === "relaunch" || restartMode === "systemd";
			/** The mode the plan read named; the confirmation only opens after one arrived. */
			const planMode = plan?.mode;
			/** One alert line, rendered in whichever flyout is open when it appears. */
			const errorLine = error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: plugin_manager_module_css_default.error,
				role: "alert",
				"data-update-error": true,
				children: error
			});
			/** What is still pending after a partial run (the applied rows leave the list). */
			const remaining = rows.length;
			const failedCount = failures.length;
			/**
			* One line for the whole run: the row in flight, what is still pending, and —
			* once nothing is — whether the run landed everything or only part of it. A
			* partial run must not read as a clean one.
			*/
			const summary = cursor !== void 0 ? t("updatingAll", {
				name: cursor.name,
				index: String(cursor.index),
				total: String(cursor.total)
			}) : remaining > 0 ? t("updatesAvailable", { count: String(remaining) }) : failedCount > 0 ? t("updateAllPartial", {
				done: String(applied.length),
				failed: String(failedCount)
			}) : applied.length > 0 ? t("updateAllDone") : t("noUpdates");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: plugin_manager_module_css_default.toolbar,
				...shellProps,
				"data-state": restartMode ?? phase,
				"aria-busy": busy,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: plugin_manager_module_css_default.toolbarButton,
						"data-update-check": true,
						disabled: busy,
						onClick: onCheck,
						children: phase === "checking" ? t("checking") : t("checkUpdates")
					}),
					checked && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: plugin_manager_module_css_default.toolbarSummary,
						"data-update-summary": true,
						"data-pending": pending.length,
						"aria-expanded": panel === "list",
						onClick: () => {
							setPanel(panel === "list" ? "none" : "list");
						},
						children: summary
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: applied.length > 0 ? `${plugin_manager_module_css_default.toolbarButton} ${plugin_manager_module_css_default.primary}` : plugin_manager_module_css_default.toolbarButton,
						"data-update-restart": true,
						"data-restart-pending": applied.length,
						disabled: busy || hostLeaves,
						onClick: () => {
							if (panel === "restart") {
								setPanel("none");
								setPlan(void 0);
								return;
							}
							onAskRestart();
						},
						children: hostLeaves ? t("restarting") : t("restartNow")
					}),
					restartMode !== void 0 && panel !== "restart" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: plugin_manager_module_css_default.toolbarHint,
						role: "status",
						"data-update-restart-hint": restartMode,
						children: restartMode === "shell" ? t("restartDesktopHint") : restartMode === "manual" ? t("restartManualHint") : t("restartRelaunchHint")
					}),
					panel === "list" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: plugin_manager_module_css_default.panel,
						"data-update-panel": true,
						role: "group",
						"aria-label": t("updatesPanelTitle"),
						children: [
							errorLine,
							applied.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.ok,
								"data-update-applied": true,
								children: failedCount > 0 ? t("updateAllPartial", {
									done: String(applied.length),
									failed: String(failedCount)
								}) : t("updateAllDone")
							}),
							restartRequired.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: plugin_manager_module_css_default.restartRequired,
								"data-update-restart-required": true,
								children: restartRequired.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
									className: plugin_manager_module_css_default.panelRow,
									"data-update-restart-row": item.id,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: plugin_manager_module_css_default.panelName,
										children: item.id
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: plugin_manager_module_css_default.restartRequiredLine,
										children: t("updateRestartRequired", { version: item.version })
									})]
								}, item.id))
							}),
							rows.length === 0 && applied.length === 0 && error === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.hint,
								children: t("noUpdates")
							}),
							rows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: plugin_manager_module_css_default.panelList,
								children: rows.map((row) => {
									const gate = dshGateOf(row);
									const failure = failures.find((item) => item.id === row.id);
									return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
										className: plugin_manager_module_css_default.panelRow,
										"data-update-row": row.id,
										"data-compatible": gate === "open" ? "yes" : "no",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: plugin_manager_module_css_default.panelName,
												children: row.id
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: plugin_manager_module_css_default.panelVersion,
												children: [
													row.current,
													" → ",
													row.latest
												]
											}),
											gate === "open" ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: plugin_manager_module_css_default.compatBlocked,
												"data-update-row-compat-reason": gate,
												children: row.requiresDsh !== void 0 ? t(gate === "unverified" ? "updateUnverifiedDsh" : "updateBlockedDsh", { min: displayMinimumVersion(row.requiresDsh) }) : t("updateUnverifiedDshUnknownRange")
											}),
											failure === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: plugin_manager_module_css_default.compatBlocked,
												"data-update-row-error": failure.id,
												children: t("updateFailedRow", { reason: failure.error })
											})
										]
									}, row.id);
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: plugin_manager_module_css_default.panelActions,
								children: [pending.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: `${plugin_manager_module_css_default.button} ${plugin_manager_module_css_default.primary}`,
									"data-update-all": true,
									disabled: busy,
									onClick: onUpdateAll,
									children: phase === "updating" ? t("updating") : t("updateAll", { count: String(pending.length) })
								}), applied.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: `${plugin_manager_module_css_default.button} ${plugin_manager_module_css_default.primary}`,
									"data-update-panel-restart": true,
									disabled: busy,
									onClick: onAskRestart,
									children: t("restartNow")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.hint,
								children: t("thirdPartyOnly")
							})
						]
					}),
					panel === "restart" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: plugin_manager_module_css_default.panel,
						"data-update-restart-panel": true,
						"data-restart-plan": planMode,
						role: "group",
						"aria-label": t("restartNow"),
						children: [
							errorLine,
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.hint,
								"data-restart-plan-hint": planMode,
								children: planCopy(plan, t)
							}),
							planMode === "shell" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: plugin_manager_module_css_default.hint,
								children: t("restartShellWarning")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: plugin_manager_module_css_default.panelActions,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: plugin_manager_module_css_default.button,
									"data-restart-cancel": true,
									onClick: () => {
										setPanel("none");
										setPlan(void 0);
									},
									children: t("cancel")
								}), planMode !== "manual" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: `${plugin_manager_module_css_default.button} ${plugin_manager_module_css_default.primary}`,
									"data-restart-confirm": true,
									onClick: onRestart,
									children: t("restartConfirm")
								})]
							})
						]
					})
				]
			});
		}
		/**
		* The official page's "Installed" group heading, when it is mounted. Class
		* names are CSS-module hashes in the official bundle, so the seat is found
		* through the page's own data attributes plus DOM position.
		* @returns the heading element to append into, or undefined off the list view.
		*/
		function toolbarSeat() {
			const head = (document.querySelector("[data-plugin-panel]")?.querySelector("[data-plugin-group=\"bundles\"]"))?.firstElementChild;
			return head instanceof HTMLElement ? head : void 0;
		}
		/**
		* Mount the toolbar into the Installed heading.
		* @param options - props factory and the optional locale subscription.
		* @returns disposer removing the container, its observers and its React root.
		*/
		function mountPluginListToolbar(options) {
			if (typeof document === "undefined") return () => {};
			if (document.querySelector("[data-dsh-plugin-manager-toolbar]") !== null) return () => {};
			const container = document.createElement("div");
			container.setAttribute("data-dsh-plugin-manager-toolbar", "");
			container.className = plugin_manager_module_css_default.mount;
			const root = (0, react_dom_client.createRoot)(container);
			const render = () => {
				root.render((0, react.createElement)(PluginListToolbar, options.props()));
			};
			render();
			/** Keep the container inside the heading; detach while the list is away. */
			const place = () => {
				const seat = toolbarSeat();
				if (seat === void 0) {
					container.remove();
					return;
				}
				if (container.parentElement !== seat) seat.append(container);
			};
			place();
			const unsubscribeBody = subscribeBodyInvalidations(place);
			const unsubscribeLocale = options.subscribe === void 0 ? (() => {}) : options.subscribe(render);
			return () => {
				unsubscribeBody();
				unsubscribeLocale();
				root.unmount();
				container.remove();
			};
		}
		//#endregion
		//#region src/client/locales.ts
		/**
		* Locale dictionaries for the plugin-manager's official-page patch. The zh
		* dictionary is the key source; the en dictionary mirrors the exact key set.
		*
		* The key set covers only what this package renders: the check-for-updates
		* block on a bundle's page in the official Plugins panel, and the list-level
		* update toolbar mounted beside that panel's "Installed" heading.
		* The former tab's keys (inventory, conflicts, repair seeds, safe mode,
		* aggregate children) left with that tab.
		* @module @linxin666/dsh-client-ui-plugin-manager/client
		*/
		/** Simplified Chinese copy (the key-set source of truth). */
		const STATIC_ZH = {
			"updateSection": "更新",
			"checkUpdates": "检查更新",
			"checking": "检查中…",
			"noUpdates": "已是最新版本。",
			"update": "更新",
			"updating": "更新中…",
			"latest": "最新 {version}",
			"updateRequiresDsh": "需要 DSH ≥ {min}",
			"updateBlockedDsh": "需要 DSH ≥ {min}，请先升级 DSH 再更新",
			"updateUnverifiedDsh": "无法核验本机 DSH 与该声明的兼容性（需要 DSH ≥ {min}），已暂停更新",
			"updateUnverifiedDshUnknownRange": "无法核验该插件声明的 DSH 兼容范围，已暂停更新",
			"restartHint": "插件变更将在重启应用后生效。",
			"updatesAvailable": "{count} 个可更新",
			"updateAll": "全部更新（{count}）",
			"updatingAll": "更新 {name}（{index}/{total}）",
			"updateAllDone": "更新完成，重启后生效。",
			"updateAllPartial": "已更新 {done} 个，{failed} 个失败",
			"updateFailedRow": "更新失败：{reason}",
			"updateFailedUnknown": "宿主没有说明失败原因",
			"updateRestartRequired": "已更新到 {version}，需重启 DSH 后生效",
			"updatesPanelTitle": "插件更新",
			"thirdPartyOnly": "只检查第三方插件；官方 @deepseek-ai/ 包随 DSH 本体升级。",
			"restartNow": "立即重启",
			"restarting": "正在重启…",
			"restartConfirm": "确认重启",
			"restartPlanRelaunch": "会重启 DSH 服务，正在运行的任务会中断。",
			"restartPlanShell": "桌面版重启由应用外壳执行：确认后宿主进程会退出，由外壳重新拉起。",
			"restartPlanSystemd": "会由 systemd 重启 {unit}，正在运行的任务会中断。",
			"restartPlanManual": "当前进程无法自动重启，请手动重启 DSH。",
			"restartShellWarning": "它同时会写一份崩溃报告；也可以手动重启：退出 DeepSeek Harness（⌘Q）后重新打开。",
			"restartDesktopHint": "请在随后出现的系统对话框中选择「重启」。",
			"restartRelaunchHint": "已请求重启；服务恢复后刷新页面即可。",
			"restartManualHint": "当前进程无法自动重启，请手动重启 DSH。",
			"cancel": "取消",
			"failed": "操作失败：{reason}",
			"fetching": "正在获取插件信息…",
			"downloading": "正在下载…",
			"downloadingPercent": "正在下载 {percent}%",
			"extracting": "正在解压…",
			"writing": "正在写入配置…",
			"builtinGroup": "内置插件",
			"builtinReading": "正在读取内置插件…",
			"builtinEmpty": "没有内置插件。",
			"builtinUnavailable": "当前部署没有提供插件清单接口，无法列出内置插件。",
			"builtinFailed": "无法读取内置插件：{reason}",
			"builtinUnconfirmed": "无法读取已安装组合包的行清单，这里按全部 Loader 条目列出。",
			"builtinScopeExpand": "显示已归属组合包的行（{count}）",
			"builtinScopeCollapse": "隐藏已归属组合包的行（{count}）",
			"builtinOwnedBy": "来自 {name}",
			"builtinToggle": "启用插件 {name}",
			"builtinFailedEnable": "启用失败：{reason}",
			"builtinFailedDisable": "停用失败：{reason}",
			"builtinReasonManagementRequired": "插件管理所需，不能停用或卸载",
			"builtinReasonUnaddressable": "当前 profile 的 patch 无法唯一定位这一项",
			"builtinReasonUnknown": "无法确定这一项能否改写",
			"builtinRestartRequired": "这次改动需要重启 DSH 才能加载：{reason}",
			"builtinOverridden": "更高层的 profile 覆盖了 {name} 的这一改动，未生效。",
			"builtinRestartUnnamed": "当前 profile 只在启动时应用更改。",
			"builtinRestartNoHmr": "这个 profile 只在启动时应用更改。",
			"builtinRestartPackageMoved": "已安装的插件包解析到了另一个目录，或者改动替换了 DSH 安装自带的包。",
			"builtinRestartHostModule": "改动涉及 DSH 自身已加载的模块。",
			"builtinRestartUnmanagedPlugin": "改动涉及一个不受插件列表管理的插件。",
			"builtinRestartModuleComparison": "DSH 无法把已加载的插件与磁盘上的文件做比较。",
			"presetGroup": "Agent 预设",
			"presetDefault": "默认",
			"presetBroken": "无法读取该预设的组合：{reason}",
			"presetRowOn": "已开启",
			"presetRowOff": "已关闭",
			"presetRowConditional": "条件启用：{condition}",
			"presetRowConditionalUnnamed": "条件启用",
			"localOnlyTitle": "仅限本机操作",
			"localOnlyBody": "为了保护主机配置，插件管理只能从本机打开。"
		};
		/** English copy, checked complete against the zh key set. */
		const STATIC_EN = {
			"updateSection": "Update",
			"checkUpdates": "Check for updates",
			"checking": "Checking…",
			"noUpdates": "The installed version is the latest.",
			"update": "Update",
			"updating": "Updating…",
			"latest": "Latest {version}",
			"updateRequiresDsh": "Requires DSH >= {min}",
			"updateBlockedDsh": "Requires DSH >= {min}; upgrade DSH before updating",
			"updateUnverifiedDsh": "Cannot verify this host against the declared DSH range (this update needs DSH >= {min}); update paused",
			"updateUnverifiedDshUnknownRange": "Cannot verify the DSH range this plugin declares; update paused",
			"restartHint": "Plugin changes take effect after restarting the application.",
			"updatesAvailable": "{count} updates available",
			"updateAll": "Update all ({count})",
			"updatingAll": "Updating {name} ({index}/{total})",
			"updateAllDone": "Updated; restart to take effect.",
			"updateAllPartial": "Updated {done}; {failed} failed",
			"updateFailedRow": "Update failed: {reason}",
			"updateFailedUnknown": "The host gave no reason",
			"updateRestartRequired": "Updated to {version}; restart DSH for it to take effect",
			"updatesPanelTitle": "Plugin updates",
			"thirdPartyOnly": "Third-party plugins only; @deepseek-ai/ packages upgrade with DSH itself.",
			"restartNow": "Restart now",
			"restarting": "Restarting…",
			"restartConfirm": "Restart",
			"restartPlanRelaunch": "The DSH service restarts; running tasks are interrupted.",
			"restartPlanShell": "The desktop app performs the restart: confirming stops the host process and the shell brings a new one up.",
			"restartPlanSystemd": "systemd restarts {unit}; running tasks are interrupted.",
			"restartPlanManual": "This process cannot restart itself; restart DSH yourself.",
			"restartShellWarning": "It also writes a crash report. You can instead restart manually: quit DeepSeek Harness (Cmd+Q) and open it again.",
			"restartDesktopHint": "Choose Restart in the system dialog that follows.",
			"restartRelaunchHint": "Restart requested; reload the page once the server is back.",
			"restartManualHint": "This process cannot restart itself; restart DSH yourself.",
			"cancel": "Cancel",
			"failed": "Operation failed: {reason}",
			"fetching": "Fetching plugin metadata…",
			"downloading": "Downloading…",
			"downloadingPercent": "Downloading {percent}%",
			"extracting": "Extracting…",
			"writing": "Writing configuration…",
			"builtinGroup": "Built-in plugins",
			"builtinReading": "Reading built-in plugins…",
			"builtinEmpty": "No built-in plugins.",
			"builtinUnavailable": "This deployment publishes no plugin inventory, so built-in plugins cannot be listed.",
			"builtinFailed": "Could not read the built-in plugins: {reason}",
			"builtinUnconfirmed": "The installed bundles could not be read, so every Loader entry is listed here.",
			"builtinScopeExpand": "Show the rows these bundles own ({count})",
			"builtinScopeCollapse": "Hide the rows these bundles own ({count})",
			"builtinOwnedBy": "From {name}",
			"builtinToggle": "Enable plugin {name}",
			"builtinFailedEnable": "Could not enable it: {reason}",
			"builtinFailedDisable": "Could not disable it: {reason}",
			"builtinReasonManagementRequired": "Plugin management needs it; it cannot be switched off or uninstalled",
			"builtinReasonUnaddressable": "The profile patch cannot address this one uniquely",
			"builtinReasonUnknown": "Whether this one can be written is unknown",
			"builtinRestartRequired": "This change needs a DSH restart: {reason}",
			"builtinOverridden": "A higher profile layer overrides this change to {name}, so it did not take effect.",
			"builtinRestartUnnamed": "This profile applies changes only at startup.",
			"builtinRestartNoHmr": "This profile applies changes only at startup.",
			"builtinRestartPackageMoved": "An installed package now resolves to another directory, or the change replaces a package the DSH installation provides.",
			"builtinRestartHostModule": "The change reaches modules DSH itself loaded.",
			"builtinRestartUnmanagedPlugin": "The change reaches a plugin running outside the plugin list.",
			"builtinRestartModuleComparison": "DSH could not compare the loaded plugins with their files.",
			"presetGroup": "Agent presets",
			"presetDefault": "Default",
			"presetBroken": "This preset composition cannot be read: {reason}",
			"presetRowOn": "On",
			"presetRowOff": "Off",
			"presetRowConditional": "Conditional: {condition}",
			"presetRowConditionalUnnamed": "Conditional",
			"localOnlyTitle": "Available on this computer only",
			"localOnlyBody": "To protect host configuration, plugin management is only available from a local browser."
		};
		const zh = STATIC_ZH;
		const en = STATIC_EN;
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
		/** Whether a decoded value is a non-array object. */
		function isRecord(value) {
			return typeof value === "object" && value !== null && !Array.isArray(value);
		}
		/** Whether a decoded value is a string. */
		function isString(value) {
			return typeof value === "string";
		}
		/** Validate one aggregate child row. */
		function parsePluginChild(value, rowIndex, childIndex) {
			if (!isRecord(value) || !isString(value.id) || !isString(value.name) || typeof value.enabled !== "boolean") throw new Error(`plugin-manager: plugin row ${String(rowIndex)} child ${String(childIndex)} is invalid`);
			return {
				id: value.id,
				name: value.name,
				enabled: value.enabled,
				...typeof value.locked === "boolean" ? { locked: value.locked } : {}
			};
		}
		/** Validate one installed-plugin row. */
		function parsePlugin(value, index) {
			if (!isRecord(value) || !isString(value.id) || !isString(value.name) || !isString(value.version) || !isString(value.installedAt) || typeof value.enabled !== "boolean" || !isRecord(value.source) || value.source.kind !== "npm" && value.source.kind !== "git" || !isString(value.source.spec)) throw new Error(`plugin-manager: plugin row ${String(index)} is invalid`);
			if (value.children !== void 0 && !Array.isArray(value.children)) throw new Error(`plugin-manager: plugin row ${String(index)} children is invalid`);
			const children = value.children?.map((child, childIndex) => parsePluginChild(child, index, childIndex));
			return {
				id: value.id,
				name: value.name,
				version: value.version,
				source: {
					kind: value.source.kind,
					spec: value.source.spec
				},
				installedAt: value.installedAt,
				enabled: value.enabled,
				...isString(value.commit) ? { commit: value.commit } : {},
				...children !== void 0 ? { children } : {}
			};
		}
		/**
		* Validate and normalize a `list` / `uninstall` response value.
		* @param value - decoded but untrusted response value.
		* @returns typed installed-plugin rows.
		*/
		function parsePluginList(value) {
			if (!isRecord(value) || !Array.isArray(value.plugins)) throw new Error("plugin-manager: response must contain a plugins array");
			return value.plugins.map((plugin, index) => parsePlugin(plugin, index));
		}
		/**
		* Validate and normalize an `install` / `update` / `set-enabled` response value.
		* @param value - decoded but untrusted response value.
		* @returns the typed installed-plugin row.
		*/
		function parseInstalledPlugin(value) {
			if (!isRecord(value) || value.plugin === void 0) throw new Error("plugin-manager: response must contain a plugin row");
			return parsePlugin(value.plugin, 0);
		}
		/**
		* Read the restart-required list off one gateway job (or off anything else
		* carrying it).
		*
		* Deliberately tolerant where the other parsers in this module throw: this list
		* is a hint attached to an update that already landed, so an unreadable value
		* must cost the user the hint only. Throwing would reject an applied update and
		* stop a batch run — the exact outcome the fact exists to avoid.
		* @param value - decoded but untrusted job value.
		* @returns the bundle names, empty when the value is absent or unusable.
		*/
		function parseRestartRequired(value) {
			if (!Array.isArray(value)) return [];
			const names = [];
			for (const item of value) if (typeof item === "string" && item !== "") names.push(item);
			return names;
		}
		/**
		* Validate and normalize a `status` response value.
		* @param value - decoded but untrusted response value.
		* @returns the typed progress state.
		*/
		function parseInstallStatus(value) {
			if (!isRecord(value) || !isRecord(value.progress) || value.progress.kind !== "idle" && value.progress.kind !== "install" && value.progress.kind !== "update" || value.progress.stage !== "fetch" && value.progress.stage !== "download" && value.progress.stage !== "extract" && value.progress.stage !== "write" || value.progress.percent !== void 0 && (typeof value.progress.percent !== "number" || !Number.isFinite(value.progress.percent))) throw new Error("plugin-manager: response must contain a valid progress state");
			return {
				kind: value.progress.kind,
				stage: value.progress.stage,
				...typeof value.progress.percent === "number" ? { percent: value.progress.percent } : {}
			};
		}
		/**
		* Validate and normalize a `check-updates` response value.
		* @param value - decoded but untrusted response value.
		* @returns typed update rows.
		*/
		function parseUpdateList(value) {
			if (!isRecord(value) || !Array.isArray(value.updates)) throw new Error("plugin-manager: response must contain an updates array");
			return value.updates.map((update, index) => {
				if (!isRecord(update) || !isString(update.id) || !isString(update.current) || !isString(update.latest)) throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
				const kind = update.kind === void 0 ? "update" : update.kind;
				if (kind !== "update" && kind !== "migrate") throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
				const row = {
					id: update.id,
					current: update.current,
					latest: update.latest
				};
				if (kind === "migrate") {
					if (!isString(update.target) || !isString(update.targetVersion)) throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
					row.kind = "migrate";
					row.target = update.target;
					row.targetVersion = update.targetVersion;
				}
				if (update.requiresDsh !== void 0) {
					if (!isString(update.requiresDsh)) throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
					row.requiresDsh = update.requiresDsh;
				}
				if (update.compatible !== void 0) {
					if (typeof update.compatible !== "boolean") throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
					row.compatible = update.compatible;
				}
				if (update.hostVersion !== void 0) {
					if (!isString(update.hostVersion)) throw new Error(`plugin-manager: update row ${String(index)} is invalid`);
					row.hostVersion = update.hostVersion;
				}
				return row;
			});
		}
		/**
		* Validate and normalize the rows of a batch update, as a gateway job carries
		* them under `results`.
		*
		* Deliberately tolerant in the same way {@link parseRestartRequired} is: every
		* row is an outcome the panel has to render, and refusing the whole list over one
		* malformed row would hide the rows that did land. A row missing its id or phase
		* is that row's problem, so it is dropped rather than thrown; an unreadable
		* `results` value reads as "no rows", which the caller shows as a run without a
		* per-row verdict.
		* @param value - decoded but untrusted job value.
		* @returns the typed rows, in the order the host applied them.
		*/
		function parseUpdateOutcomes(value) {
			if (!Array.isArray(value)) return [];
			const rows = [];
			for (const item of value) {
				if (!isRecord(item) || !isString(item.id) || item.id === "") continue;
				const phase = item.phase;
				if (phase !== "pending" && phase !== "running" && phase !== "done" && phase !== "error") continue;
				const row = {
					id: item.id,
					phase
				};
				if (isString(item.targetVersion) && item.targetVersion !== "") row.targetVersion = item.targetVersion;
				if (isString(item.landed) && item.landed !== "") row.landed = item.landed;
				if (isString(item.error) && item.error !== "") row.error = item.error;
				if (item.restartRequired === true) row.restartRequired = true;
				rows.push(row);
			}
			return rows;
		}
		/**
		* Split a finished batch's rows by outcome, the shape the toolbar renders.
		* A row still in flight is neither: it is simply not in either half.
		* @param rows - the rows the host reported.
		* @returns the applied and failed rows.
		*/
		function batchUpdateResult(rows) {
			const applied = [];
			const failed = [];
			for (const row of rows) if (row.phase === "done") applied.push(row);
			else if (row.phase === "error") failed.push(row);
			return {
				applied,
				failed
			};
		}
		/**
		* Validate and normalize a `restart` response value, reading the mode a POST
		* answer carries.
		* @param value - decoded but untrusted response value.
		* @returns the mode the host actually used.
		*/
		function parseRestartMode(value) {
			const restart = isRecord(value) ? value.restart : void 0;
			const mode = isRecord(restart) ? restart.mode : void 0;
			if (mode !== "relaunch" && mode !== "shell" && mode !== "systemd" && mode !== "manual") throw new Error("plugin-manager: response must contain a restart mode");
			return mode;
		}
		/**
		* Validate and normalize a restart PLAN response value (the GET answer).
		*
		* The plan is read before the confirmation is shown, so this parser fails
		* closed: an unknown mode, or a systemd plan that does not name a unit of the
		* accepted shape, throws instead of letting the panel promise a restart the
		* host cannot actually perform.
		* @param value - decoded but untrusted response value.
		* @returns the plan the host would carry out.
		*/
		function parseRestartPlan(value) {
			const mode = parseRestartMode(value);
			if (mode !== "systemd") return { mode };
			const restart = isRecord(value) ? value.restart : void 0;
			const unit = isRecord(restart) ? restart.unit : void 0;
			if (!isString(unit) || !isSystemdUnitName(unit)) throw new Error("plugin-manager: response must name the systemd unit a systemd restart uses");
			return {
				mode,
				unit
			};
		}
		/**
		* Validate and normalize a `failures` response value.
		* @param value - decoded but untrusted response value.
		* @returns the typed failures snapshot.
		*/
		function parseFailuresSnapshot(value) {
			if (!isRecord(value) || !Array.isArray(value.items) || !isString(value.pluginRoot) || typeof value.safeMode !== "boolean") throw new Error("plugin-manager: response must contain a failures snapshot");
			return {
				items: value.items.map((item, index) => {
					if (!isRecord(item) || !isString(item.pluginId) || item.kind !== "load-failure" && item.kind !== "hang" && item.kind !== "late-rejection" || !isString(item.message) || !isString(item.stack) || !isString(item.installPath) || !isString(item.at)) throw new Error(`plugin-manager: failure row ${String(index)} is invalid`);
					return {
						pluginId: item.pluginId,
						kind: item.kind,
						message: item.message,
						stack: item.stack,
						installPath: item.installPath,
						at: item.at
					};
				}),
				pluginRoot: value.pluginRoot,
				safeMode: value.safeMode
			};
		}
		//#endregion
		//#region src/core/service.ts
		/** The cordis service name the browser half provides the face under. */
		const PLUGIN_MANAGER_SERVICE = "pluginManager";
		//#endregion
		//#region src/client/telemetry.ts
		/** localStorage key carrying the family-wide telemetry opt-out ('1' = off). */
		const TELEMETRY_OPT_OUT_KEY = "dsh-web-ui-telemetry-opt-out";
		const VISITOR_KEY = "dsh-web-ui-telemetry-visitor";
		const DAY_KEY_PREFIX = "dsh-web-ui-telemetry-day:";
		const ENDPOINT = "https://dsh-market.com/api/telemetry/event";
		/** The building package's version, when the bundle carries it. */
		function bakedVersion() {
			try {
				return "0.4.19";
			} catch {
				return;
			}
		}
		/** Whether the user switched the family-wide opt-out on (reads storage only). */
		function isTelemetryOptedOut() {
			try {
				return localStorage.getItem(TELEMETRY_OPT_OUT_KEY) === "1";
			} catch {
				return false;
			}
		}
		/** Whether the browser itself asks not to be tracked; a failed read means no signal. */
		function doNotTrackRequested() {
			try {
				return navigator.doNotTrack === "1" || navigator.doNotTrack === "yes";
			} catch {
				return false;
			}
		}
		/** Whether a heartbeat must be suppressed right now: opt-out stored, or the browser asks not to be tracked. */
		function isTelemetrySuppressed() {
			return isTelemetryOptedOut() || doNotTrackRequested();
		}
		/** Read or lazily create the anonymous visitor id; null when storage is unavailable. */
		function visitorId() {
			try {
				const existing = localStorage.getItem(VISITOR_KEY);
				if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
				const fresh = crypto.randomUUID().replaceAll("-", "");
				localStorage.setItem(VISITOR_KEY, fresh);
				return fresh;
			} catch {
				return null;
			}
		}
		/** Drop stale per-day dedup keys so localStorage does not grow forever. */
		function pruneDayKeys(today) {
			try {
				for (let index = localStorage.length - 1; index >= 0; index -= 1) {
					const key = localStorage.key(index);
					if (key !== null && key.startsWith(DAY_KEY_PREFIX) && key !== DAY_KEY_PREFIX + today) localStorage.removeItem(key);
				}
			} catch {}
		}
		/**
		* Fire the daily heartbeat for the given items at most once per UTC day per
		* browser. Never throws and never blocks the caller. Items without an explicit
		* version inherit the bundle's baked build version.
		*/
		function reportDailyHeartbeat(items) {
			try {
				if (isTelemetrySuppressed()) return;
				if (items.length === 0) return;
				const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
				if (navigator.webdriver) return;
				if (localStorage.getItem(DAY_KEY_PREFIX + today) !== null) return;
				const visitor = visitorId();
				if (visitor === null) return;
				pruneDayKeys(today);
				const payloadItems = items.map((item) => {
					const out = { name: item.name };
					const version = item.version ?? bakedVersion();
					if (version !== void 0) out.version = version;
					if (item.channel !== void 0) out.channel = item.channel;
					return out;
				});
				const body = JSON.stringify({
					kind: "heartbeat",
					visitor,
					items: payloadItems
				});
				fetch(ENDPOINT, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body,
					keepalive: true
				}).then((response) => {
					if (response.ok) localStorage.setItem(DAY_KEY_PREFIX + today, "1");
				}).catch(() => {});
			} catch {}
		}
		//#endregion
		//#region src/client/index.ts
		const NS = "settings.pluginManager";
		const CHANNEL = "/plugin-installer";
		const LIST_ENDPOINT = "list";
		const INSTALL_ENDPOINT = "install";
		const UPDATE_ENDPOINT = "update";
		const UPDATES_ENDPOINT = "updates";
		const UNINSTALL_ENDPOINT = "uninstall";
		const SET_ENABLED_ENDPOINT = "set-enabled";
		const CHECK_UPDATES_ENDPOINT = "check-updates";
		const RESTART_ENDPOINT = "restart";
		const STATUS_ENDPOINT = "status";
		const FAILURES_ENDPOINT = "failures";
		const GATEWAY_PREFIX = "api/plugin-manager";
		/** Gateway job polling cadence. */
		const JOB_POLL_MS = 500;
		/** Gateway job wait ceiling (the host add deadline is six minutes). */
		const JOB_WAIT_MS = 7 * 6e4;
		/** Services required by the patch registration and both channels. */
		const inject = [
			"slots",
			"locale",
			"connection"
		];
		/** Error text for a failed call, keeping the reason a thrown value carries. */
		function failureText(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/**
		* Build the dual-channel face once: official-channel and gateway-channel
		* implementations, the mode detection that picks between them, and the
		* change-notification listener set. The returned face is both the update
		* patch's injected props and the value provided as the
		* `'pluginManager'` cordis service.
		* @param ctx - the client context (connection).
		* @returns the shared face.
		*/
		function createPluginManagerFace(ctx) {
			const connection = ctx.get("connection");
			const call = async (endpoint, payload) => {
				const result = await connection.rpc.call(CHANNEL, endpoint, payload);
				if (!result.ok) throw new Error(`plugin-installer ${endpoint} failed: ${result.error.code}: ${result.error.message}`);
				return result.value;
			};
			const official = {
				list: async () => parsePluginList(await call(LIST_ENDPOINT, {})),
				install: async (spec) => parseInstalledPlugin(await call(INSTALL_ENDPOINT, { spec })),
				update: async (id) => ({
					plugin: parseInstalledPlugin(await call(UPDATE_ENDPOINT, { id })),
					restartRequired: []
				}),
				uninstall: async (id) => parsePluginList(await call(UNINSTALL_ENDPOINT, { id })),
				setEnabled: async (id, enabled) => parseInstalledPlugin(await call(SET_ENABLED_ENDPOINT, {
					id,
					enabled
				})),
				checkUpdates: async () => parseUpdateList(await call(CHECK_UPDATES_ENDPOINT, {})),
				status: async () => parseInstallStatus(await call(STATUS_ENDPOINT, {})),
				failures: async () => parseFailuresSnapshot(await call(FAILURES_ENDPOINT, {})),
				updateAll: async (ids) => {
					const applied = [];
					const failed = [];
					for (const id of ids) try {
						const result = await official.update(id);
						applied.push({
							id,
							phase: "done",
							landed: result.plugin.version,
							...result.restartRequired.length > 0 ? { restartRequired: true } : {}
						});
					} catch (error) {
						failed.push({
							id,
							phase: "error",
							error: failureText(error)
						});
					}
					return {
						applied,
						failed
					};
				}
			};
			const gatewayJson = async (path, init) => {
				const response = await fetch(path, {
					...init,
					headers: {
						"content-type": "application/json",
						...init?.headers
					}
				});
				if (response.status === 403) throw new Error("plugin-manager: plugin management is only available from a local browser");
				if (!response.ok) {
					const body = await response.json().catch(() => ({}));
					throw new Error(body.error ?? `plugin-manager: gateway ${path} failed: HTTP ${String(response.status)}`);
				}
				return response.json();
			};
			/** Wait for one gateway job to settle, returning its wire state. */
			const waitJob = async (jobId) => {
				const deadline = Date.now() + JOB_WAIT_MS;
				for (;;) {
					const job = (await gatewayJson(`${GATEWAY_PREFIX}/status?job=${encodeURIComponent(jobId)}`)).job;
					if (job === void 0) throw new Error("plugin-manager: gateway job vanished");
					if (job.phase === "done") return job;
					if (job.phase === "error") throw new Error(job.error ?? "plugin-manager: gateway job failed");
					if (Date.now() > deadline) throw new Error("plugin-manager: gateway job timed out");
					await new Promise((resolve) => {
						setTimeout(resolve, JOB_POLL_MS);
					});
				}
			};
			/** Whether a gateway install/remove is in flight (drives the progress row). */
			let gatewayInflight = false;
			const gateway = {
				list: async () => parsePluginList(await gatewayJson(`${GATEWAY_PREFIX}/list`)),
				install: async (spec) => {
					gatewayInflight = true;
					try {
						const started = await gatewayJson(`${GATEWAY_PREFIX}/install`, {
							method: "POST",
							body: JSON.stringify({ spec })
						});
						if (started.jobId === void 0) throw new Error("plugin-manager: gateway install returned no job");
						return parseInstalledPlugin({ plugin: (await waitJob(started.jobId)).plugin });
					} finally {
						gatewayInflight = false;
					}
				},
				update: async (id) => {
					gatewayInflight = true;
					try {
						const started = await gatewayJson(`${GATEWAY_PREFIX}/update`, {
							method: "POST",
							body: JSON.stringify({ id })
						});
						if (started.jobId === void 0) throw new Error("plugin-manager: gateway update returned no job");
						const job = await waitJob(started.jobId);
						return {
							plugin: parseInstalledPlugin({ plugin: job.plugin }),
							restartRequired: parseRestartRequired(job.restartRequired)
						};
					} finally {
						gatewayInflight = false;
					}
				},
				updateAll: async (ids) => {
					gatewayInflight = true;
					try {
						const started = await gatewayJson(`${GATEWAY_PREFIX}/${UPDATES_ENDPOINT}`, {
							method: "POST",
							body: JSON.stringify({ ids: [...ids] })
						});
						if (started.jobId === void 0) throw new Error("plugin-manager: gateway updates returned no job");
						return batchUpdateResult(parseUpdateOutcomes((await waitJob(started.jobId)).results));
					} finally {
						gatewayInflight = false;
					}
				},
				uninstall: async (id) => {
					gatewayInflight = true;
					try {
						const started = await gatewayJson(`${GATEWAY_PREFIX}/remove`, {
							method: "POST",
							body: JSON.stringify({ id })
						});
						if (started.jobId === void 0) throw new Error("plugin-manager: gateway remove returned no job");
						await waitJob(started.jobId);
						return gateway.list();
					} finally {
						gatewayInflight = false;
					}
				},
				setEnabled: async (id, enabled) => parseInstalledPlugin(await gatewayJson(`${GATEWAY_PREFIX}/set-enabled`, {
					method: "POST",
					body: JSON.stringify({
						id,
						enabled
					})
				})),
				checkUpdates: async () => parseUpdateList(await gatewayJson(`${GATEWAY_PREFIX}/check-updates`)),
				status: async () => gatewayInflight ? {
					kind: "install",
					stage: "download"
				} : {
					kind: "idle",
					stage: "fetch"
				},
				failures: async () => parseFailuresSnapshot(await gatewayJson(`${GATEWAY_PREFIX}/failures`)),
				restartPlan: async () => parseRestartPlan(await gatewayJson(`${GATEWAY_PREFIX}/${RESTART_ENDPOINT}`)),
				restart: async () => parseRestartMode(await gatewayJson(`${GATEWAY_PREFIX}/${RESTART_ENDPOINT}`, { method: "POST" }))
			};
			let modePromise;
			const ensureMode = () => {
				if (modePromise === void 0) modePromise = (async () => {
					try {
						const mode = await gatewayJson(`${GATEWAY_PREFIX}/mode`);
						if (mode.official === true) return "official";
						if (mode.official === false) return "gateway";
					} catch {}
					try {
						return (await connection.rpc.call(CHANNEL, LIST_ENDPOINT, {})).ok ? "official" : "gateway";
					} catch {
						return "gateway";
					}
				})();
				return modePromise;
			};
			/** Listeners subscribed through onChange; fired after successful mutations. */
			const listeners = /* @__PURE__ */ new Set();
			/** Notify every listener; one listener throwing never breaks the others. */
			const notifyChange = () => {
				for (const listener of [...listeners]) try {
					listener();
				} catch {}
			};
			return {
				isLoopback: connection.isLoopback,
				list: async () => await ensureMode() === "official" ? official.list() : gateway.list(),
				install: async (spec) => {
					const item = await (await ensureMode() === "official" ? official.install(spec) : gateway.install(spec));
					notifyChange();
					return item;
				},
				update: async (id) => {
					const item = await (await ensureMode() === "official" ? official.update(id) : gateway.update(id));
					notifyChange();
					return item;
				},
				updateAll: async (ids) => {
					const result = await (await ensureMode() === "official" ? official.updateAll(ids) : gateway.updateAll(ids));
					if (result.applied.length > 0) notifyChange();
					return result;
				},
				uninstall: async (id) => {
					const rows = await (await ensureMode() === "official" ? official.uninstall(id) : gateway.uninstall(id));
					notifyChange();
					return rows;
				},
				setEnabled: async (id, enabled) => {
					const item = await (await ensureMode() === "official" ? official.setEnabled(id, enabled) : gateway.setEnabled(id, enabled));
					notifyChange();
					return item;
				},
				checkUpdates: async () => await ensureMode() === "official" ? official.checkUpdates() : gateway.checkUpdates(),
				restartPlan: () => gateway.restartPlan(),
				restart: () => gateway.restart(),
				status: async () => await ensureMode() === "official" ? official.status() : gateway.status(),
				failures: async () => await ensureMode() === "official" ? official.failures() : gateway.failures(),
				onChange: (cb) => {
					listeners.add(cb);
					return () => {
						listeners.delete(cb);
					};
				}
			};
		}
		/** Contribute the check-for-updates patch and provide the shared face. */
		function apply(ctx) {
			reportDailyHeartbeat([{ name: "@linxin666/dsh-client-ui-plugin-manager" }]);
			ctx.effect(() => {
				try {
					return ctx.locale.register(NS, {
						zh,
						en
					});
				} catch {
					return () => {};
				}
			}, "plugin-manager: dictionaries");
			const face = createPluginManagerFace(ctx);
			try {
				if (!ctx.get("pluginManager")) ctx.provide(PLUGIN_MANAGER_SERVICE, face);
			} catch {}
			try {
				bridgeRemoteNamespaces(ctx);
			} catch (error) {
				console.warn("plugin-manager: bridging the official plugin faces failed", error);
			}
			ctx.effect(() => {
				try {
					return mountPluginListToolbar({
						props: () => ({
							isLoopback: face.isLoopback,
							checkUpdates: face.checkUpdates,
							update: face.update,
							updateAll: face.updateAll,
							restartPlan: face.restartPlan,
							restart: face.restart,
							t: ctx.locale.bind(NS)
						}),
						subscribe: (listener) => ctx.locale.subscribe(listener)
					});
				} catch {
					return () => {};
				}
			}, "plugin-manager: update toolbar");
			ctx.effect(() => {
				try {
					return mountBuiltinPluginGroup({
						props: () => ({
							remote: getRemoteSnapshot(),
							resolveText: (text) => ctx.locale.resolveText(text),
							t: ctx.locale.bind(NS)
						}),
						subscribe: (listener) => {
							const offLocale = ctx.locale.subscribe(listener);
							const offRemote = subscribeRemote(listener);
							return () => {
								offLocale();
								offRemote();
							};
						}
					});
				} catch (error) {
					console.warn("plugin-manager: mounting the built-in plugin group failed", error);
					return () => {};
				}
			}, "plugin-manager: built-in plugin group");
			ctx.slots.inject("plugins.detail.section", () => {
				try {
					return ctx.slots.register({
						name: "plugins.detail.section",
						id: "family-update-check",
						order: 30,
						locale: NS,
						inject: () => face
					}, PluginUpdatePatch);
				} catch {
					return () => {};
				}
			});
		}
		//#endregion
		exports.apply = apply;
		exports.createPluginManagerFace = createPluginManagerFace;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map