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
import { type ChildProcess, type SpawnOptions } from 'node:child_process';
import { type RestartMode } from '../core/protocol.ts';
/** How a restart request is carried out (single source: core/protocol.ts). */
export type { RestartMode };
/** The command line a relaunch re-executes. */
export interface RelaunchCommand {
    /** Absolute path of the executable (Node, or the Electron binary in Node mode). */
    execPath: string;
    /** argv after the script path: what `node <argv[0]> <argv[1..]>` ran. */
    argv: string[];
    /** Working directory the replacement starts in. */
    cwd: string;
    /** Environment the replacement and its plugin subprocesses inherit. */
    env: NodeJS.ProcessEnv;
}
/** One restart verdict. */
export interface RestartPlan {
    mode: RestartMode;
    /** Present exactly when mode is 'relaunch'. */
    command?: RelaunchCommand;
    /** Present exactly when mode is 'systemd': the unit systemd is asked to restart. */
    unit?: string;
}
/** The process facts the verdict is derived from. */
export interface RestartFacts {
    /** Whether the running profile was inferred from the packaged Desktop launcher. */
    desktop?: boolean;
    env: NodeJS.ProcessEnv;
    execPath: string;
    argv: readonly string[];
    execArgv?: readonly string[];
    cwd: string;
    /** Whether stdio is a terminal (a launch a human can see and stop). */
    interactive: boolean;
    /** The systemd unit this process runs as, when it runs as one. */
    systemd?: SystemdFacts;
}
/** The systemd unit this host was started as, when it was started as one. */
export interface SystemdFacts {
    /** Unit name as the cgroup spells it, e.g. `dsh-web.service`. */
    unit: string;
    /** Which manager owns the unit: this user's own manager, or the system manager. */
    scope: 'user' | 'system';
}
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
export declare function parseSystemdFacts(cgroup: string, env: NodeJS.ProcessEnv, managerSocket: boolean): SystemdFacts | undefined;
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
export declare function readSystemdFacts(env?: NodeJS.ProcessEnv, cgroupFile?: string): SystemdFacts | undefined;
/** Grace period between answering the restart request and leaving the process. */
export declare const RESTART_EXIT_DELAY_MS = 400;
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
export declare const SHELL_RESTART_CAPABILITY_ENV = "DSH_SHELL_RESTARTS_HOST";
/**
 * Whether the launching shell promises to bring the host back after it exits.
 * @param env - the environment the host was launched with.
 * @returns true only for an opt-in marker value of `1`.
 */
export declare function shellRestartIsSupported(env: NodeJS.ProcessEnv): boolean;
/** How long the helper waits for this process to disappear before giving up on the wait. */
export declare const RESTART_WAIT_MS = 30000;
/**
 * Decide how a restart request is carried out.
 * @param facts - the running process's launch facts.
 * @returns the planned mode, with the relaunch command when one is used and
 *   the systemd unit when systemd performs the restart.
 */
export declare function planRestart(facts: RestartFacts): RestartPlan;
/** Absolute path of the relaunch journal this plugin appends to. */
export declare function restartLogPath(home?: string): string;
/**
 * Start the detached relaunch helper.
 * @param command - the command line the replacement runs.
 * @param logPath - journal the helper (and the replacement's output) appends to.
 * @returns true when a helper process was actually created.
 */
export declare function startRelaunchHelper(command: RelaunchCommand, logPath?: string): boolean;
/** Effect seams for {@link requestUnitRestart} (tests replace them). */
export interface UnitRestartRuntime {
    /** Start the manager command; the default is node's own `spawn`. */
    spawn?: (executable: string, args: readonly string[], options: SpawnOptions) => ChildProcess;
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
export declare function requestUnitRestart(unit: string, logPath?: string, runtime?: UnitRestartRuntime): boolean;
/** Effect seams for {@link performRestart} (tests replace them). */
export interface RestartRuntime {
    /** Start the relaunch helper; false means no replacement was created. */
    startHelper?: (command: RelaunchCommand) => boolean;
    /** Ask systemd to restart one unit. */
    requestUnit?: (unit: string) => void;
    /** Leave this process. */
    exit?: () => void;
    /** Schedule the exit (delay seam). */
    schedule?: (run: () => void, delayMs: number) => void;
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
export declare function performRestart(plan: RestartPlan, runtime?: RestartRuntime): RestartMode;
