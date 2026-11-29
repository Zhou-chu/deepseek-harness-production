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
