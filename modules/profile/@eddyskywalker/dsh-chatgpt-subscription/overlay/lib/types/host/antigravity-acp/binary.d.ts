/**
 * Finding, and when necessary fetching, the official Antigravity CLI executable.
 *
 * Three rules shape this module:
 *
 * 1. **A usable local CLI wins.** Most people who want this line already have
 *    Antigravity installed, and running their own signed binary is both more
 *    honest and more current than a copy this plugin fetched. The download is a
 *    fallback, not the default.
 * 2. **The published archive is verified, never trusted.** The `sha256` comes
 *    from the official ACP Registry entry and is pinned in this file; a byte that
 *    does not match is deleted, not executed. Redirects are refused so a moved
 *    archive cannot redirect the fetch somewhere else.
 * 3. **Nothing is installed system-wide.** The extracted files live under
 *    `<DSH_HOME>/cache/antigravity-acp/<version>/`, are never copied into PATH,
 *    and are removed by name on failure - this repository forbids recursive
 *    deletion, and a cache directory is exactly where a stray recursive delete
 *    would do the most damage.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/binary
 */
/** One downloadable archive for one platform, transcribed from the official ACP Registry. */
export interface AcpBinaryRelease {
    /** Registry version this entry describes. */
    version: string;
    /** Archive URL. */
    url: string;
    /** sha256 of the archive, as the registry publishes it. */
    sha256: string;
    /** Executable inside the extracted archive, relative to the extraction root. */
    executable: string;
}
/**
 * The registry entry this build was verified against.
 *
 * Source: `https://github.com/agentclientprotocol/registry` →
 * `antigravity-acp/agent.json`, fetched 2026-11-12. `license: proprietary`;
 * the archive is fetched from `dl.google.com` at install time and is never
 * redistributed with this package.
 */
export declare const ACP_BINARY_VERSION = "1.5.0";
/** Platform archives, keyed by `process.platform` + `process.arch`. */
export declare const ACP_BINARY_RELEASES: Readonly<Record<string, AcpBinaryRelease>>;
/** Largest archive this line will download; the Windows build is ~80 MB. */
export declare const ACP_MAX_ARCHIVE_BYTES: number;
/** A resolved executable. */
export interface ResolvedAcpBinary {
    /** Absolute path to the executable. */
    path: string;
    /** How it was found. */
    kind: 'configured' | 'local-cli' | 'downloaded';
    /** The CLI version when it could be read. */
    version?: string;
}
/**
 * Arguments for the resolved executable.
 * The registry's standalone server already speaks ACP on stdio and rejects the
 * full CLI's acp and disable-telemetry flags. Detect configured paths too.
 */
export declare function acpLaunchArgs(binary: ResolvedAcpBinary): string[];
/** Where a resolution attempt looked and what it found, for the status card. */
export interface AcpBinaryDiagnostics {
    /** Every candidate path tried, in order. */
    tried: string[];
    /** The failure that ended the search, when nothing usable was found. */
    error?: string;
    /**
     * True when the search stopped short of installing: nothing local was found and
     * this read was not allowed to download. The card says so instead of claiming
     * the download failed - it was never attempted.
     */
    deferred?: boolean;
}
/** Test seams so this module can be exercised with no network and no home directory. */
export interface AcpBinaryOptions {
    /** Platform key; defaults to the running platform. */
    platform?: string;
    /** Directory the download cache lives in. */
    cacheRoot?(): string;
    /** `fetch` implementation. */
    fetchFn?: typeof fetch;
    /** Environment the `DSH_ANTIGRAVITY_ACP_BIN` override is read from. */
    env?: NodeJS.ProcessEnv;
    /** Home directory used to find `~/.gemini/bin/agy`. */
    home?(): string;
    /** Reads the CLI version; returns undefined when the binary does not answer. */
    readVersion?(command: string): Promise<string | undefined>;
    /**
     * Whether a missing executable may be downloaded.
     *
     * A *passive* read (the settings card rendering, the composer badge polling) may
     * not: downloading a ~100 MB archive is an action, and it used to happen behind
     * a page render for a user who had not asked for anything. Only an explicit
     * action - a refresh click, the self-check, or an actual turn - sets this true.
     * Defaults to true so every existing caller keeps the active behaviour.
     */
    download?: boolean;
}
/** How long a resolved executable is reused before the disk is read again. */
export declare const BINARY_CACHE_TTL_MS: number;
/** One resolution result, exactly as the resolver returned it. */
export interface AcpBinaryResolution {
    binary?: ResolvedAcpBinary;
    diagnostics: AcpBinaryDiagnostics;
}
/** Candidate paths the local CLI may live at, most specific first. */
export declare function localCliCandidates(home: string, platform: string): string[];
/** Absolute path of the cached executable for one release. */
export declare function cachedExecutablePath(root: string, release: AcpBinaryRelease): string;
/**
 * Resolve the executable this line should run.
 *
 * Order: an explicit setting, the environment override, the local Antigravity
 * CLI, then the verified download. A candidate that exists but does not answer
 * `--version` is skipped rather than reported as usable - a broken shim on PATH
 * is the commonest way this goes wrong, and failing at resolution is a far better
 * error than failing mid-turn.
 *
 * @param configured - An absolute path the user set, or `null`.
 * @param options - Test seams.
 * @returns The executable and how it was found, plus what was tried.
 */
export declare function resolveAcpBinary(configured: string | null, options?: AcpBinaryOptions): Promise<{
    binary?: ResolvedAcpBinary;
    diagnostics: AcpBinaryDiagnostics;
}>;
/**
 * A cached answer to "which executable may this line run?".
 *
 * Resolution touches the disk once per candidate and spawns `agy --version` to
 * prove the file answers, which is not something a page render should do. The
 * answer is therefore reused for a few minutes; a change of `binaryPath` and the
 * refresh click invalidate or force it.
 *
 * A cached *passive* answer is never served to an active caller: if the reading
 * was taken without permission to download and found nothing, a turn asking the
 * same question must still be allowed to fetch the release.
 */
export declare class AcpBinaryCache {
    private readonly resolve;
    private readonly now;
    private readonly ttlMs;
    private value;
    private fetchedAt;
    private withDownload;
    private inflight;
    /** Whether the in-flight read is allowed to install. */
    private inflightDownload;
    /**
     * @param resolve - Reads the real answer; called at most once per window.
     * @param now - Clock seam.
     * @param ttlMs - How long one answer stays valid.
     */
    constructor(resolve: (options: {
        download?: boolean;
    }) => Promise<AcpBinaryResolution>, now?: () => number, ttlMs?: number);
    /** The cached answer, when one is still valid. */
    peek(): AcpBinaryResolution | undefined;
    /**
     * Read the resolution, reusing a valid answer or one in-flight read.
     *
     * @param options - `force` re-reads the disk; `download` allows fetching a release.
     * @returns The executable (when one was found) and what was tried.
     */
    read(options?: {
        force?: boolean;
        download?: boolean;
    }): Promise<AcpBinaryResolution>;
    /** Forget the answer, e.g. because the configured path just changed. */
    invalidate(): void;
}
/**
 * Download and extract one release.
 *
 * The archive is fetched whole (bounded), hashed, and only then extracted; an
 * entry whose path escapes the extraction root is skipped, and a mismatched hash
 * deletes the archive by name and throws.
 *
 * @param release - Registry entry to fetch.
 * @param root - Cache root.
 * @param fetchFn - `fetch` implementation.
 * @returns Absolute path of the extracted executable.
 */
export declare function downloadRelease(release: AcpBinaryRelease, root: string, fetchFn: typeof fetch): Promise<string>;
/**
 * Extract the entries of a ZIP this line downloaded itself.
 *
 * Deliberately narrow: stored or deflated entries only, no encryption, no path
 * outside the destination. The archive comes from a pinned URL with a verified
 * hash, so this is defence in depth rather than the only barrier.
 *
 * @param archivePath - The verified archive.
 * @param destination - Extraction root.
 */
export declare function extractZipEntries(archivePath: string, destination: string): Promise<void>;
//# sourceMappingURL=binary.d.ts.map