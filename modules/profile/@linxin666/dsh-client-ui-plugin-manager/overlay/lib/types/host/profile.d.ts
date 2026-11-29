/**
 * Profile resolution and manifest reads for the gateway host half. The npm
 * web runtime has no plugin-installer service, so this package resolves the
 * boot profile from the host process's own argv (the launcher fact) and reads
 * the profile's package.json and cordis.patch.yml directly — reads only; every
 * write goes through the official CLI or the patch-row editor.
 * @module @linxin666/dsh-client-ui-plugin-manager/host
 */
/**
 * The launched-profile slice the official runtime publishes on the host
 * context as `profileContext` (`{ name, dir, patchPath, installAnchor, ... }`).
 * It is a contract observation, not an import: the gateway needs the same
 * three facts the runtime already resolved, and rebuilding them from
 * `--profile` / `DSH_HOME` cannot name the profile on a launcher that passes
 * neither. This package still treats the value as foreign input: the name is
 * traversal-checked, the directory must be an absolute traversal-free path,
 * and the patch path is accepted only when it is the profile's own patch file
 * — it is a WRITE target, so a foreign path there would redirect the
 * gateway's row writes outside the profile it mounts.
 */
export interface LaunchedProfile {
    name?: unknown;
    dir?: unknown;
    patchPath?: unknown;
    /**
     * Absolute path of the running installation's own `@deepseek-ai/dsh`
     * package.json — the launcher's install anchor. Its `version` IS the version
     * of the DSH this process booted, so it answers the compatibility question
     * without spawning anything; on a packaged Desktop install it is the only
     * source that does, because no `dsh` reaches that host's PATH (issue #1819).
     */
    installAnchor?: unknown;
}
/** Resolved locations of one profile's writable surface. */
export interface ProfileFacts {
    /** Profile name (the directory under $DSH_HOME/profiles). */
    profileName: string;
    /** Absolute profile directory. */
    profileDir: string;
    /** Absolute path of the profile's cordis.patch.yml. */
    patchPath: string;
    /** Absolute path of the profile's package.json. */
    packageJsonPath: string;
    /** True when the profile was inferred from the packaged desktop host. */
    desktop?: boolean;
}
/**
 * Strip a leading UTF-8 byte order mark (U+FEFF), which commonly appears in
 * files edited or created on Windows (PowerShell / Notepad).
 */
export declare function stripBom(text: string): string;
/** Read the packaged desktop app's persisted active profile, when present. */
export declare function desktopSelectedProfile(env?: NodeJS.ProcessEnv): string | undefined;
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
export declare function launchedInstallAnchor(launched: LaunchedProfile | undefined): string | undefined;
/**
 * Read the `version` field of one package manifest, tolerating every failure:
 * a missing file, an unreadable one (a stripped asar entry), malformed JSON, or
 * a non-string version all read as "no version". Callers fall back to their next
 * source rather than reporting a version nobody declared.
 * @param manifestPath - absolute path of a package.json.
 * @returns the declared version, or undefined.
 */
export declare function readManifestVersion(manifestPath: string): string | undefined;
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
export declare function isPackagedDesktopArgv(argv: readonly string[]): boolean;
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
export declare function desktopProfileDirFromArgv(argv: readonly string[]): string | undefined;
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
export declare function resolveProfile(argv?: readonly string[], env?: NodeJS.ProcessEnv, launched?: LaunchedProfile, desktopLauncher?: boolean): ProfileFacts;
/** The profile package.json surface the gateway reads. */
export interface ProfileManifest {
    /** dsh.profile.bundles entries (may be absent). */
    bundles: string[];
    /** package.json dependencies: package name -> install spec. */
    dependencies: Record<string, string>;
}
/**
 * Read the profile manifest; a missing or malformed file fails loud.
 * @param packageJsonPath - absolute path of the profile's package.json.
 * @returns the parsed bundles and dependencies.
 */
export declare function readProfileManifest(packageJsonPath: string): Promise<ProfileManifest>;
/**
 * Remove selected entries from the profile manifest's `dsh.profile.bundles`,
 * conservatively: a single backup copy, then a tmp write and an atomic-ish
 * rename over the target — the same discipline as the patch-row editor. Every
 * other key (dependencies included) round-trips untouched; entries not in
 * `names` keep their order. A missing bundles array is a no-op write.
 * @param packageJsonPath - absolute path of the profile's package.json.
 * @param names - bundle entries to strip (package names).
 */
export declare function stripProfileBundles(packageJsonPath: string, names: readonly string[]): Promise<void>;
/**
 * Move one bundle entry to a position in `dsh.profile.bundles`, preserving
 * every unrelated entry. The plugin-manager migration uses this to keep the
 * renamed aggregate at the same layer position it occupied before the
 * remove/update cycle instead of leaving the CLI append at the end.
 * @param packageJsonPath - absolute path of the profile manifest.
 * @param name - bundle entry to move.
 * @param index - desired zero-based position.
 */
export declare function reorderProfileBundle(packageJsonPath: string, name: string, index: number): Promise<void>;
/**
 * Read the profile patch text; a missing file is an empty layer.
 * @param patchPath - absolute path of cordis.patch.yml.
 * @returns the file text, or `[]` when absent.
 */
export declare function readPatchText(patchPath: string): Promise<string>;
/** Whether a profile directory exists (the gateway needs an initialized profile). */
export declare function profileExists(profileDir: string): boolean;
