/**
 * Version parsing plus the requirement reader for the update compatibility
 * check. The declared minimum lives in the published package manifest under
 * `dsh.engines.dsh`, falling back to the top-level `engines.dsh` and then to
 * the `@deepseek-ai/dsh` peer; the range forms a manifest may use are the
 * full node-semver range grammar.
 *
 * This module is shared by both halves and therefore stays free of `semver`,
 * which is a node package: it parses and compares a single `X.Y.Z[-pre]`
 * version, which is all the browser half needs to render a declared range
 * (`displayMinimumVersion`) and all the host half needs to accept a probed
 * host version (`parseDshVersion`). The range verdict itself lives in the
 * host-only `../host/dsh-compat.ts`, which evaluates the declaration with
 * `semver.satisfies(host, range, { includePrerelease: true })` — the exact
 * call the official boot gate makes, so `||`, `^`, `~`, multi-comparator
 * and x-ranges all decide the same way here as they do at boot.
 *
 * Everything here is pure and tolerant of untrusted input: a malformed value
 * means "cannot verify", which the callers treat as a fail-closed verdict
 * when a requirement was declared (issue #754).
 * @module @linxin666/dsh-client-ui-plugin-manager/core
 */
/** One parsed DSH host or package version. */
export interface DshVersion {
    major: number;
    minor: number;
    patch: number;
    /** Prerelease identifiers, numeric identifiers kept as numbers (semver order). */
    prerelease: readonly (number | string)[];
}
/**
 * Parse a DSH host or package version string.
 * @param value - e.g. `0.1.0-rc.8`, `v1.2.3`.
 * @returns the parsed version, or undefined when malformed.
 */
export declare function parseDshVersion(value: string): DshVersion | undefined;
/**
 * Compare two version strings by semver order (a release is newer than any
 * prerelease of the same tuple).
 * @returns -1 / 0 / 1, or undefined when either side is malformed.
 */
export declare function compareVersions(left: string, right: string): number | undefined;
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
export declare function displayMinimumVersion(minimum: string): string;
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
export declare function dshRequirementOf(manifest: {
    dsh?: unknown;
    engines?: unknown;
    peerDependencies?: unknown;
}): string | undefined;
