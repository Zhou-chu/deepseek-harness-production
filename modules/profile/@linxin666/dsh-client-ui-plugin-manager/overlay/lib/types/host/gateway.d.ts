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
import { type ChildProcess } from 'node:child_process';
import type { InstalledPluginItem } from '../core/protocol.ts';
import type { ControlChange } from '../core/conflict.ts';
import { type ProfileFacts } from './profile.ts';
import { type OutputCapture } from './console-output.ts';
/**
 * Validate an install spec or package id against shell metacharacters.
 * @param spec - the user-supplied spec or id.
 * @returns the rejection message, or undefined when the spec is safe.
 */
export declare function unsafeSpecReason(spec: string): string | undefined;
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
export declare function reportsIgnoredBuilds(output: string): boolean;
/** One row of a batch update, as this gateway holds it. */
export interface GatewayUpdateOutcome {
    /** Package name this row applies. */
    id: string;
    /** The exact version the route resolved for this row; absent when it was refused up front. */
    targetVersion?: string;
    /** What has happened to this row so far. */
    phase: 'pending' | 'running' | 'done' | 'error';
    /** The version that landed, present on a `done` row. */
    landed?: string;
    /** Why this row could not be applied, present on an `error` row. */
    error?: string;
    /** Whether the landed version is on disk but not loaded in this process. */
    restartRequired?: boolean;
}
/**
 * One row a batch update was asked to apply: a target the route resolved, or the
 * refusal it produced instead. Refused rows are answers the run must not retry —
 * already at the newest version, not a direct registry plugin, a DSH minimum this
 * host does not satisfy — and carrying them in the same list means the caller
 * reads one ledger for the whole batch.
 */
export type GatewayUpdateEntry = {
    kind: 'apply';
    id: string;
    version: string;
} | {
    kind: 'migrate';
    id: string;
    targetId: string;
    targetVersion: string;
    targetSpec: string;
} | {
    kind: 'refused';
    id: string;
    error: string;
};
/** One CLI-backed operation in flight or settled. */
export interface GatewayJob {
    id: string;
    action: 'install' | 'update' | 'update-all' | 'migrate' | 'remove';
    spec: string;
    /** Installed package ID for an in-place npm update. */
    targetId?: string;
    /** Exact registry version the update must land on. */
    targetVersion?: string;
    /** Legacy package being migrated away from. */
    sourceId?: string;
    /** Exact install spec for the target package. */
    targetSpec?: string;
    phase: 'running' | 'done' | 'error';
    /** The installed row on success (install) or the removed row (remove). */
    plugin?: InstalledPluginItem;
    /** Layer changes the CLI applied, normalized for the conflict panel. */
    conflicts?: ControlChange[];
    /**
     * Duplicate-mount safeguard notices: bundles entries the CLI's
     * reconciliation added but the composition already mounted through a patch
     * row, stripped back out so the next boot cannot double-mount. Each notice
     * carries the conflict-row shape (the entry left the bundles layer:
     * enabled -> uninstalled) so the tab can render it with the existing rows;
     * the package itself stays installed and row-mounted.
     */
    notices?: ControlChange[];
    /**
     * Bundles whose new version is on disk but not loaded in this process: the
     * official manager answered `application: 'restart-required'` for the run
     * that applied it, so the plugin is installed and its rows are gone until the
     * host restarts (issue #1905). Absent on an update that took effect in place.
     * The job is still `done` either way — the version landed — and this fact
     * rides the same job wire as `plugin`, so the caller can say so instead of
     * reporting a clean in-place update.
     */
    restartRequired?: string[];
    /**
     * The rows a batch update (`update-all`) works through, in the order it was
     * asked to apply them: the version the route resolved for each plugin, the
     * phase it is in, and the reason it could not be applied. The batch job itself
     * settles `done` once the last row is answered — the rows carry the failures,
     * because one plugin that cannot move must not throw away the ones behind it.
     */
    results?: GatewayUpdateOutcome[];
    /** The batch row in flight, present only while a batch job runs. */
    current?: string;
    /**
     * Conditions a settled run reported while still carrying its change out:
     * pnpm's own words about a non-zero exit the gateway accepted because the
     * profile really moved ({@link reportsIgnoredBuilds}). The job is `done` —
     * the packages are installed — and this rides the same optional string-list
     * fact channel as {@link GatewayJob.restartRequired}, because the `notices`
     * ledger records row-state moves in the conflict-row shape and a build-script
     * diagnostic is neither a row nor a state.
     */
    warnings?: string[];
    error?: string;
}
/** The binary search roots for the dsh CLI. */
export declare function findDshBinary(env?: NodeJS.ProcessEnv, platform?: string, exists?: (path: string) => boolean, hostEntryPath?: string | undefined, resourcesPath?: string | undefined): string | null;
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
export declare function hostBundleDir(binary: string | null, name: string, exists?: (path: string) => boolean, resolveReal?: (path: string) => string | undefined): string | undefined;
/**
 * Read a file's leading bytes for the shebang probe. Every failure — a missing
 * file, a directory, a permission error, an unreadable asar entry — reads as
 * "no head", so the caller falls back to spawning the path directly.
 * @param path - file to probe.
 * @returns the leading text, or undefined.
 */
export declare function readFileHead(path: string): string | undefined;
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
export declare function isNodeScript(path: string, readHead?: (path: string) => string | undefined): boolean;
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
export declare function dshSpawnCommand(binary: string, platform?: string, localNodeExists?: (path: string) => boolean, binJsExists?: (path: string) => boolean, readHead?: (path: string) => string | undefined): {
    command: string;
    argsPrefix: string[];
};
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
export declare function windowsCmdPath(env?: NodeJS.ProcessEnv): string;
/** Build the exact cmd.exe command line required to execute a trusted .cmd shim. */
export declare function windowsCmdShimArgs(binary: string, args: readonly string[]): string[];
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
export declare function withPrependedPath(env: NodeJS.ProcessEnv, dir: string, platform?: string): NodeJS.ProcessEnv;
/**
 * Exit code reported for a child that never became a process. Node delivers a
 * failed spawn as an `error` event whose `close` may never follow, and every
 * consumer of a spawned child waits for `close` alone.
 */
export declare const SPAWN_FAILURE_EXIT_CODE = -1;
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
export declare function guardSpawnFailure(child: ChildProcess): ChildProcess;
/** One spawned child's exit verdict. */
export interface ChildExit {
    /** The process exit code, or {@link SPAWN_FAILURE_EXIT_CODE} when it never started. */
    code: number | null;
    /** The spawn failure reason, present only when no process was created. */
    spawnError?: string;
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
export declare function awaitChildExit(child: ChildProcess): Promise<ChildExit>;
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
export declare function awaitCliExit(child: ChildProcess, output: OutputCapture, timeoutMs?: number): Promise<number | null>;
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
export declare function spawnDsh(binary: string, args: string[], env: NodeJS.ProcessEnv): ChildProcess;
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
export declare function composedEntryIdsOf(dump: string): Set<string> | undefined;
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
export declare function detectOfficialChannels(binary: string, profileName: string, env?: NodeJS.ProcessEnv, spawnImpl?: typeof spawnDsh): Promise<boolean>;
/**
 * The official in-process plugin manager (`@deepseek-ai/dsh-plugin-manager`),
 * read from the host context as a contract observation — not an import, exactly
 * like the profile facts and the installer wire shapes this package already
 * mirrors. It is the same writer the official Plugins page drives, and on an
 * application-owned profile it is the ONLY writer: `dsh plugin --profile desktop
 * …` is refused before pnpm starts ("profile \"desktop\" is managed
 * exclusively by the Electron application"), and the launcher hands that
 * manager its bundled package-manager invocation through launcher facts.
 */
export interface NativePluginManager {
    /**
     * Install one package spec through the official manager. Since 0.2.1-rc.2 it
     * refuses a package the profile already carries while the host mounts the `hmr`
     * service (`already-installed`), which is every profile host, so an in-place
     * update cannot be one call there.
     * @param spec - package spec (e.g. `@scope/pkg@1.2.3`).
     * @param options - activation choice and the request id the run is tracked under.
     * @returns the manager's own verdict ({@link NativeManagerOutcome}); the caller
     * re-reads the profile as well, but must read this first — a refusal resolves.
     */
    installBundle(spec: string, options?: {
        enabled?: boolean;
        requestId?: string;
    }): Promise<unknown>;
    /**
     * Replace an installed bundle with a published version through the official
     * manager (0.2.2-rc.1 and later). The manager checks the target on the
     * registry first, removes the installed version when the host mounts `hmr`,
     * installs the target with the same selection, and reinstalls the removed
     * version when that installation fails or is cancelled — so an update is one
     * official call, not a sequence this gateway assembles.
     * Optional: the manager that ships with an older cohort has no update
     * primitive, and this gateway names that instead of guessing.
     * @param name - installed profile dependency name.
     * @param version - exact published version newer than the installed one.
     * @param options - the request id the run's progress and logs are tracked under.
     * @returns the manager's own update verdict ({@link NativeUpdateOutcome}).
     */
    updateBundle?(name: string, version: string, options?: {
        requestId?: string;
    }): Promise<unknown>;
    /**
     * Remove one profile-owned bundle through the official manager.
     * @param name - installed dependency (bundle) name.
     * @returns the manager's own verdict ({@link NativeManagerOutcome}); the caller
     * re-reads the profile as well, but must read this first — a refusal resolves.
     */
    removeBundle(name: string): Promise<unknown>;
    /**
     * Select or deselect a bundle layer while keeping the installed dependency.
     * Present on every published manager (the official Plugins page drives it),
     * and read here only to undo the deselection a refused removal leaves behind.
     * Optional because the undo is best-effort: a manager without it still
     * refuses the removal, and the report says what to do instead.
     * @param name - installed bundle name.
     * @param enabled - whether the bundle contributes its patch layer.
     * @returns the manager's own verdict ({@link NativeManagerOutcome}).
     */
    setBundleEnabled?(name: string, enabled: boolean): Promise<unknown>;
}
/**
 * The verdict the official in-process manager returns for one mutation. Its
 * internal `change()` wrapper never rejects a failed operation: it folds the
 * failure into this resolved value (`application: 'failed'` plus `error`), so a
 * resolved promise is not proof the profile moved. Reading only whether the
 * call threw reported a refused pnpm run as "the manager succeeded but nothing
 * changed" and hid the real reason (2026-09-29: `dsh-better-sidebar` update
 * blocked by `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`). Contract observation,
 * shape mirrored from `@deepseek-ai/dsh-plugin-manager`.
 */
export interface NativeManagerOutcome {
    /** `applied` or `restart-required` on success, `cancelled`, or `failed`. */
    application?: string;
    /** Whether the profile files differ from before the run. */
    changed?: boolean;
    /** Present when `application` is `failed`. */
    error?: {
        /** The manager's own failure code (`operation-error`, `incompatible-version`, …). */
        code?: string;
        /** Raw failure text for `operation-error` (the pnpm output tail). */
        diagnostic?: string;
        /** Packages an `incompatible-version` refusal names. */
        incompatible?: readonly {
            name?: string;
            version?: string;
            runtimeVersion?: string;
        }[];
    };
}
/**
 * The official manager's own failure text for one run, or undefined when its
 * verdict is not a failure. The manager resolves a failed run instead of
 * rejecting it, so this is the only place its refusal can be read — the profile
 * re-read afterwards can only say that nothing moved, never why.
 * @param outcome - the resolved value of `installBundle` / `removeBundle`.
 * @returns the failure text to report, or undefined for a run that did not fail.
 */
export declare function nativeManagerFailure(outcome: unknown): string | undefined;
/**
 * The official manager's own refusal code for one run, or undefined when its
 * verdict is not a failure. {@link nativeManagerFailure} renders the code for the
 * person; this is the same verdict read for a decision, which is how the update
 * path recognises the `already-installed` refusal it has to answer with a
 * two-phase replacement.
 * @param outcome - the resolved value of `installBundle` / `removeBundle`.
 * @returns the manager's failure code, or undefined for a run that did not fail.
 */
export declare function nativeManagerRefusalCode(outcome: unknown): string | undefined;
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
export declare function nativeManagerRestartRequired(outcome: unknown): boolean;
/**
 * The resolved value of the official manager's `updateBundle`
 * (`PluginUpdateResult` in `@deepseek-ai/dsh-plugin-manager` 0.2.2-rc.1): the
 * phase that ended the run, that phase's own verdict, and the reinstallation of
 * the removed version when the target could not be installed.
 */
export interface NativeUpdateOutcome {
    /** Version the profile carried before the run. */
    from?: string;
    /** The version the run targeted. */
    to?: string;
    /** The phase that ended the run. */
    step?: 'check' | 'remove' | 'install';
    /** That phase's verdict ({@link NativeManagerOutcome}); the run failed when it says so. */
    result?: unknown;
    /** The reinstallation of `from`; present only when the target did not land. */
    restore?: unknown;
}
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
export declare function nativeUpdateFailure(outcome: unknown): string | undefined;
/**
 * The official manager's refusal code for one update, or undefined when the
 * target landed. {@link nativeUpdateFailure} renders that verdict for the
 * person; this is the same verdict read for a decision, which is how the update
 * path recognises a `bundle-in-use` removal it answers with one retry.
 * @param outcome - the resolved value of `updateBundle`.
 */
export declare function nativeUpdateRefusalCode(outcome: unknown): string | undefined;
/**
 * Whether one update landed on disk but is not loaded in this process: the
 * phase that ended it answered `application: 'restart-required'`.
 * @param outcome - the resolved value of `updateBundle`.
 */
export declare function nativeUpdateRestartRequired(outcome: unknown): boolean;
/**
 * How a failed update left the version it removed, as a clause appended to the
 * failure: the official manager reinstalls that version itself, so the report
 * says whether the plugin is back or the person has to reinstall it by hand.
 * @param outcome - the resolved value of `updateBundle`.
 * @returns the clause, or an empty string when no reinstallation ran.
 */
export declare function nativeUpdateRestoreNote(outcome: unknown): string;
/** The gateway: serializes CLI operations through one job table and one mutation queue. */
export declare class CliGateway {
    private readonly facts;
    private readonly env;
    private readonly deps;
    private readonly jobs;
    /** Settlement order of finished jobs: the eviction ring keeps the newest {@link MAX_FINISHED_JOBS}. */
    private readonly finishedOrder;
    private counter;
    /** Mutation queue: two CLI runs must never interleave their before/after captures. */
    private queue;
    /**
     * @param facts - resolved profile locations.
     * @param env - process environment.
     * @param deps - spawn/binary seams (tests only; production uses the real CLI).
     */
    constructor(facts: ProfileFacts, env?: NodeJS.ProcessEnv, deps?: {
        spawnImpl?: typeof spawnDsh;
        findBinary?: (env: NodeJS.ProcessEnv) => string | null;
        /** The official in-process manager, when the runtime publishes one. */
        nativeManager?: () => NativePluginManager | undefined;
    });
    /**
     * Run one profile mutation after every mutation already queued. The returned
     * promise keeps the task's own result or rejection, while the queue tail is
     * always recovered so one failed write cannot block later work. Routes that
     * edit profile files directly must use this seam so they cannot overlap the
     * CLI install/remove writer.
     */
    withMutationLock<T>(task: () => Promise<T>): Promise<T>;
    /** Chain one fire-and-forget CLI mutation onto the shared queue. */
    private enqueue;
    /** Register a settled job and evict the oldest finished one beyond the ring cap. */
    private retainFinished;
    /** The dsh CLI path, through the test seam when present. */
    private binary;
    /**
     * The official in-process manager to write through, or undefined when the CLI
     * is the writer. Only an application-owned profile (a packaged Desktop launch)
     * takes this path: there the CLI refuses the profile outright, while the
     * official manager — which the launcher configures with its bundled
     * package-manager invocation — owns the same files this gateway reads. On
     * every other runtime the CLI stays the single writer, exactly as before.
     * @returns the manager, or undefined when the CLI should run.
     */
    private nativeManager;
    /**
     * Whether this gateway will write through the official in-process manager
     * instead of the CLI (an application-owned profile, see
     * {@link nativeManager}). The HTTP layer reads it so its CLI-availability
     * guard never rejects a job the CLI is not going to run.
     * @returns true when the native writer serves installs, updates and removals.
     */
    usesNativeWriter(): boolean;
    /** Run one CLI command to completion and return the bounded output. */
    private runCli;
    /** Full package spec used when restoring a legacy dependency. */
    private restoreSpec;
    /** Execute the legacy aggregate migration and settle the job. */
    private runMigration;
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
    private rollbackMigration;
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
    private incompleteRollback;
    /** Spawn the CLI, through the test seam when present. */
    private spawnCli;
    /**
     * Start an install; the caller polls {@link status}. An application-owned
     * profile runs it through the official in-process manager instead of the CLI
     * (see {@link nativeManager}), exactly like {@link update}; the job table,
     * polling contract and profile verification are identical either way.
     */
    install(spec: string): {
        jobId: string;
    };
    /**
     * Start an in-place npm update; the caller polls {@link status}. An
     * application-owned profile runs it through the official in-process manager
     * instead of the CLI (see {@link nativeManager}), and the job/status/polling
     * contract the browser half drives is identical either way.
     */
    update(id: string, version: string): {
        jobId: string;
    };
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
    private newUpdateJob;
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
    updateAll(entries: readonly GatewayUpdateEntry[]): {
        jobId: string;
    };
    /**
     * Run one update job to settlement through whichever writer owns this profile.
     *
     * An application-owned profile takes the official in-process manager, which is
     * the only writer the CLI accepts there; every other runtime keeps the CLI,
     * whose reconciliation guards this gateway compensates for (see {@link runInner}).
     * @param job - the update job being settled.
     * @param native - the official manager, or undefined when the CLI is the writer.
     */
    private settleUpdateJob;
    /** Start an install through the official in-process manager. */
    private enqueueNativeInstall;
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
    private runNativeInstall;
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
    private runNativeUpdate;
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
    private applyNativeUpdate;
    /**
     * Where a bundle sits in the layer order, read before the removal drops it.
     * @param name - the installed bundle name.
     * @returns the index in `dsh.profile.bundles`, or undefined when the profile
     * does not list it (nothing to restore in that case).
     */
    private bundleIndexOf;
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
    private restoreBundleIndex;
    /** Whether a bundle is still an installed dependency but no longer selected. */
    private bundleSelectionLost;
    /** Put a selection back after a refused removal, so the profile is as it was found. */
    private restoreBundleSelection;
    /** Start a deterministic legacy aggregate migration. */
    migrate(sourceId: string, targetId: string, targetVersion: string, targetSpec: string): {
        jobId: string;
    };
    /** One legacy aggregate migration job, registered but not yet queued. */
    private newMigrationJob;
    /**
     * Run one migration job to settlement; an unexpected failure settles the job
     * as an error without overwriting a verdict the run already recorded.
     * @param job - the migration job being settled.
     */
    private settleMigrationJob;
    /**
     * Start a removal; the caller polls {@link status}. An application-owned
     * profile removes through the official in-process manager, the same writer
     * the install and update paths use there (the CLI refuses that profile).
     */
    remove(id: string): {
        jobId: string;
    };
    /** Start a removal through the official in-process manager. */
    private enqueueNativeRemove;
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
    private runNativeRemove;
    /**
     * Read one job's current state (a shallow copy). Finished jobs beyond the
     * ring cap are evicted and read as not-found, the same as an id that never
     * existed.
     */
    status(jobId: string): GatewayJob | undefined;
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
    lastUpdateFailed(id: string, version: string): boolean;
    /** Capture the layer snapshot and the dependency names (tolerant parse). */
    private capture;
    /** The plugin row a finished operation produced (installed or removed). */
    private rowFor;
    /** Run one CLI operation to settlement; an unexpected failure settles the job as error. */
    private run;
    /** The mutation body of {@link run}. */
    private runInner;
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
    private recordToleratedExit;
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
    private stripDuplicateMounts;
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
    private compositionOf;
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
    private liveOverrideIds;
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
    private bundleLayerDir;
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
    private liveEntryNames;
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
    repairProfileRowNames(): Promise<Array<{
        id: string;
        from: string;
        to: string;
    }>>;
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
    private pruneOrphanOverrides;
    /**
     * Roll back a freshly installed dependency through the official remove
     * path (which also drops its bundle), then settle the job as an error.
     * This is the owner-aware conflict resolution: the existing plugin keeps
     * its entry ids and enablement untouched.
     */
    private rollbackInstall;
    /**
     * Insert-entry package names of one installed dependency that resolve
     * nowhere: not the dependency itself, not another profile dependency, not
     * an official @deepseek-ai/* package, and absent from every node_modules
     * the loader could import them from. Import-time failures beyond this
     * static check still surface only at the first real boot.
     */
    private unresolvableInsertNames;
    /** The new dependency of an install, when one exists. */
    private newDependency;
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
    private bundleSelectionMissing;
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
    private halfMountError;
    /** The claimed entry ids of one installed dependency (its own bundle patch, or its name). */
    private claimedEntriesOf;
    /** Whether the new install claims an entry id another plugin already holds. */
    private detectDuplicateClaims;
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
    private verifyBoot;
}
