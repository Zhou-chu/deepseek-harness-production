# Goal: Upstream baseline and local customization cleanup

## Objective

Build a sterile upstream DSH baseline for the exact production version, reproduce the GTEP oversized-session behavior there, then add local layers back one at a time to classify every runtime overlay, profile plugin, and desktop bridge as required, stale, low-quality, or redundant. Produce a safe cleanup branch/PR and, only after full isolated qualification, deploy through the existing controller transaction.

## Hard constraints

- Do not stop or modify production `E:\DeepSeekHarness-3199` PID 76788 during investigation.
- All experiments use isolated DSH_HOME, isolated port, and copied/hardlinked session data.
- Keep `SESSION_REPLAY_MAX_BYTES = 256 MiB`; do not raise it to bypass the bug.
- No production deployment without isolated qualification, browser acceptance, and automatic rollback coverage.
- Preserve GTEP three-page history rendering and oversized-session rejection.
- Record evidence under `operations/baseline-20261130/` or a temp dir; do not commit large session copies.

## Phases

1. Inventory exact runtime/profile/module versions and all local overlays.
2. Build vanilla upstream runtime/profile for `0.2.2-rc.5` in an isolated directory.
3. Copy the GTEP session (303,546,196 bytes) into the baseline home; test state/page/prompt/fork.
4. Add layers back: runtime overlays, profile plugins, desktop gtep bridge, full production.
5. Classify each local module: keep, update, remove, or fix.
6. Implement cleanup/fix on a branch with tests.
7. Run unit, Python, Playwright, and isolated production probe.
8. Open PR with evidence; deploy only through controller if acceptance is green.

## Progress log

- 2026-11-30: Goal created. Starting inventory.
- 2026-11-30: Built sterile runtime at `E:\dsh-baseline-20261130\runtime` by copying production `0.2.2-rc.5` and replacing the eight locally overlaid packages with pristine npm tarballs: `dsh-api-session-controller`, `dsh-client-connection`, `dsh-client-ui-workspace`, `dsh-commands`, `dsh-host-plugin-inventory`, `dsh-session-persistence-jsonl`, `dsh-session-query`, `dsh-web-frontend`.
- 2026-11-30: Baseline matrix on the 303,546,196-byte GTEP session:
  - L1 pristine runtime, minimal profile: `session/list` 53ms; `session/state` 25.3s (full replay); `session/page` 46ms after the state cache; `session/fork` 89.3s then `RangeError: Invalid string length`; `session/prompt` accepted and started a turn.
  - L2 production runtime (all eight overlays), minimal profile: `session/list` 34ms; `session/state` 4.25s; `session/page` 3.70s; `session/fork` 3.80s; `session/prompt` 2.94s; all four fail with the 256 MiB `SessionReplayBudgetError` wrapped as `gateway/internal`.
  - L3 pristine runtime + only `gtep-native-history` plugin: `session/list` 31ms; `session/state` 13ms; `session/page` 41-53ms; `session/fork` 7ms and `session/prompt` 10ms with `session/agent-busy` "The local archive is open for history only".
  - L4 production full profile: same user-visible behavior as L3, plus the known first-plugin-bundle startup cost.
- 2026-11-30: Confirmed the 256 MiB guard is a local persistence overlay, not upstream. Upstream replays the oversized log and crashes on fork; the guard is required by the production requirement and must stay.
- 2026-11-30: Confirmed the direct blocker is the local `gtep-native-history` plugin's `checkReadOnly()` wrappers, independent of the runtime overlays.
- 2026-11-30: Prototype in isolated L3: `session/fork` on the archive now creates a fresh session with a compact archive-tail handoff message and returns the new session id. First attempt failed because the RPC passes no `AbortSignal`; fixed with `signal ?? lifetime.signal`. The handoff initially included noisy tool-call arguments; reduced to text plus tool names and added the latest compaction summary.
- 2026-11-30: Next: gate the handoff/fork behavior behind the archive plugin, add a typed read-only prompt error, add tests, and verify in L3 and production L4.
- 2026-11-30: PR #6 merged to `main` at `99ef49fc627446f8e1788acff2491b6b14d48d58`; main build `46292535640` validate passed.
- 2026-11-30: Production promote started from the local `release/desktop-99ef49f.zip` (1434 managed files) with `DSH GitHub CD` disabled to avoid concurrent deployment. The controller's `ops/bundle.py` was synced with the new `archive-handoff.mjs` allowlist before the retry.
- 2026-11-30: Removed stale unmanaged runtime backup `index.js.replay-budget-next` (147,409 bytes, no references). `@deepseek-ai/dsh-util-values` is extraneous at the profile top level but is imported by `@linxin666/dsh-witness`; keep it. `@liustack/modlens` has no static reference in the profile patch and remains a cleanup candidate that needs runtime verification, not deletion.
- 2026-11-30: Next: read the promote receipt, verify production GTEP history and fork behavior, re-enable `DSH GitHub CD`, post Slack/issue results, then open a separate cleanup PR with the audited removals.

## Final status (2026-11-30)

- GTEP fix deployed: `phase=deployed`, 2 managed files replaced, production PID 39112, runtime commit `de09e9b`; controller/main then advanced to `46fcdfa` through the release-hardening PRs.
- Production acceptance: sidebar 5.46s, GTEP open 2.82s, three history pages 325ms / 1.55s / 66ms, plugin inventory 1.43s, 256 MiB oversized-session rejection passed.
- Archive behavior: `session/prompt` on the archive returns a typed read-only error; `session/fork` created `session-eeffb7a8-eef4-407c-b42b-346ea02dcfbb` with the handoff message, and cancel was accepted.
- The hot archive manifest/chunks and plugin directory were found missing during a failed rollback. The source session was intact; regenerated 179,340 events / 811 blocks with matching `compressedSourceBytes` and `modifiedSourceMs`, restored `archive-reader.mjs`, `archive-target.mjs`, and the old bridge, then revalidated the old service before the successful deployment.
- Release hardening: startup readiness widened to 120 attempts / 300s controller timeout; GTEP warmup now opens the archive with `inspectHistory`; hot-bridge override-only files are staged during qualification. PRs #6, #7, #8, #9 merged.
- Cleanup performed: removed the stale 147,409-byte `index.js.replay-budget-next`, stopped the three isolated baseline servers and 256 stale headless Edge processes, documented the runtime/profile inventory in `docs/audits/2026-11-30-local-customization-inventory.md`.
- `DSH GitHub CD` is enabled and idempotent at the current main build; the receipt `attemptedRun` is the successful main run `46297018920`.
- Remaining cleanup: back up the full desktop plugin directory, reduce/verify profile dependencies (`@liustack/modlens`, old `packages/` backups), and consolidate the two native-history mechanisms. These are follow-up PRs; the production GTEP fix is complete.