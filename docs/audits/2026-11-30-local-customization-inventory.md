# Local customization inventory (2026-11-30)

Scope: production install `E:\DeepSeekHarness-3199` at runtime `0.2.2-rc.5`, plus this repository's `modules/` overlays. The goal is to separate required production fixes from stale or redundant local changes before removing anything.

## Method

- Copied the production runtime and replaced the eight locally overlaid npm packages with pristine `0.2.2-rc.5` tarballs.
- Ran the same 303,546,196-byte GTEP session through the sterile runtime and through each local layer.
- Compared every overlay package against its pristine npm package with `git diff --no-index`.
- Checked profile dependencies with `npm ls`, `npm explain`, and source references.

## Runtime overlays

| Package | Local change | Evidence | Decision |
|---|---|---|---|
| `dsh-host-plugin-inventory` | `plugin-meta-cache.mjs` and inventory integration | cold inventory 47 ms vs 10–14 s; 298 entries / 18 presets | keep |
| `dsh-session-persistence-jsonl` | 256 MiB replay budget, artifact header cache, bounded cold-log memo | guard required by issue #1; header cache speeds sidebar listing | keep |
| `dsh-session-query` | `listSidebarSessions`, weighted observation cache, `DSH_SOAK_BYTE_CACHE` instrumentation | sidebar recent path and memory bound | keep; consider renaming soak diagnostics |
| `dsh-api-session-controller` | native-history page reader, idle session retirement, browser model catalog, passive-history promotion, sidebar recent list | GTEP history and cold-open fixes | keep; consolidate with the desktop plugin |
| `dsh-web-frontend` | boot prefetch of `session/list` with `cursor: sidebar:recent` | first sidebar paint | keep |
| `dsh-client-connection` | browser connection recovery changes | cold-open/network recovery | keep; small patch |
| `dsh-client-ui-workspace` | local client patch | not yet diff-reviewed line by line | review before any removal |
| `dsh-commands` | local command/typert patch | not yet diff-reviewed line by line | review before any removal |

The first six are tied to measured production behavior and must not be removed just to match upstream. The last two are small and need a focused review.

## Confirmed stale / redundant

- Removed `runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/lib/index.js.replay-budget-next` (147,409 bytes, no references). It was an unmanaged backup left beside the live `index.js`.
- `@deepseek-ai/dsh-util-values` is reported as `extraneous` by `npm ls`, but `@linxin666/dsh-witness` imports `deepFreeze` from it. Keep it; do not remove based on `npm ls` alone.
- `@liustack/modlens` has no static reference in `profile/package.json` bundles or `cordis.patch.yml`. It is a removal candidate, but it may be loaded dynamically; verify in a running profile before removing.
- `@linxin666/dsh-client-ui-skin-whale-song` has no patch row; it is a skin package managed by the skin center. Keep.

## Old local packages (candidates, not deleted)

`E:\DeepSeekHarness-3199\packages` contains multiple historical copies:

- `pcb-fullstack-1.0.1`, `pcb-fullstack-1.0.2`, `pcb-fullstack-1.0.3`
- `mcp-manager-0.2.10-compat`
- `mcp-manager-empty-transfer-failure`
- `large-fork-hotfix` (still referenced by `cordis.patch.yml`)
- `legacy-ports/companion-compat` (still referenced by the profile)
- `windows-mcp` (used by the MCP manager)

The first four look like historical backups. Before deleting, verify their package names are not referenced by `profile/package.json`, `cordis.patch.yml`, or a live plugin import. They are outside the release package and do not affect current runtime behavior.

## Configuration coupling

`run-desktop-service.ps1` still sets `DSH_NATIVE_HISTORY_INDEX` / `DSH_NATIVE_HISTORY_ID` to the older `gtep-20261128-210829` archive (`session-14e859fc...`), while `cordis.patch.yml` loads `gtep-native-history` for `gtep-hot-24cee685` (`session-24cee685...`). Both mechanisms are active:

- the runtime overlay serves the 212 MB older archive;
- the desktop plugin serves the 303 MB hot archive and now provides archive fork/continue.

This is not the cause of the GTEP bug, but it is easy to misread. Consolidating on the plugin, or documenting why both remain, is a follow-up cleanup. Do not remove the older archive or its environment without confirming the user still wants that history visible.

## Startup readiness

The first production promote after this audit failed at `start-service`: the new service had not finished its first plugin bundle within the previous 45-second readiness window, and the automatic restore used the same window. The service was restored manually and verified. The controller now waits up to 300 seconds, and the production `manage-dsh.ps1` readiness loop uses 120 attempts. This is a deployment timing fix, not a runtime plugin change; keep the browser acceptance and rollback gates unchanged.

## Next cleanup PRs

1. Review the two small client/command overlays and either document or upstream them.
2. Verify `@liustack/modlens` at runtime, then remove it from `profile/package.json` if unused.
3. Archive the confirmed old `packages/` backups after a reference check; keep `large-fork-hotfix`, `legacy-ports`, and `windows-mcp`.
4. Consolidate the two native-history mechanisms or add an explicit comment in `run-desktop-service.ps1`.
5. Re-run the sterile baseline and the production qualification after each removal; do not batch unrelated removals into the GTEP fix.

## Independent qualification fixture

The qualification snapshot must contain the primary archive manifest and a distinct secondary archive manifest under its own .native-history directory, alongside the corresponding isolated session copies. The second manifest is selected only when its session identity, compressed source length, and source modification time match a local session. Missing or ambiguous matches fail qualification; the existing replay budget and browser checks remain unchanged. The snapshot is local-only and must not point at live session storage. Do not commit session files, archive manifests or private logs.

On release 46fcdfa, a fixed local snapshot passed the full isolated qualification after recovering the secondary archive manifest from an existing backup: sidebar 5.315 s, first GTEP render 2.812 s, four history pages, and the existing replay budget check passed. This was a single isolated run, not a claim of stable production rendering.
