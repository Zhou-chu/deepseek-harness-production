/**
 * This line's own preferences: one small JSON document, written atomically.
 *
 * The document is deliberately the only state this line owns. Sign-in lives in
 * the official `agy` process, the model catalogue is the server's, and the
 * conversation is the harness's - so what is left is exactly what a user chose:
 * which models to show, which thinking level new turns start at, how permission
 * requests are answered, and where the executable came from.
 *
 * `enabledModelIds` is tri-state and the file carries a version marker for the
 * same reason the Ollama line does: `null` (no filter) and `[]` (every model
 * off) mean opposite things, and a schema default that folded one into the other
 * would silently switch a line off. A file without the marker predates this line
 * and cannot exist; the marker is here so the next change is a migration rather
 * than a reinterpretation.
 *
 * @module dsh-chatgpt-subscription/host/antigravity-acp/settings
 */
import type { AntigravityAcpNativeToolPolicy, AntigravityAcpPermissionPolicy } from '../../shared/antigravity-acp-contracts.ts';
/** Schema version of the settings document this module writes. */
export declare const SETTINGS_VERSION = 1;
/** Everything this line stores about itself. */
export interface AntigravityAcpSettings {
    /** Whether the line serves requests at all. */
    enabled: boolean;
    /** Model ids to offer; `null` means no filter. */
    enabledModelIds: string[] | null;
    /** Thinking level new turns start at; `null` keeps the server's default. */
    defaultReasoningEffort: string | null;
    /** How the agent's permission requests are answered. */
    permissionPolicy: AntigravityAcpPermissionPolicy;
    /**
     * What happens when the agent uses one of its own tools instead of the bridge.
     *
     * `allow` records the call and keeps the turn alive; `cancel` fails the turn at
     * the first such call. The strict mode is opt-in because ACP cannot unload the
     * agent's built-in tools: a model that wants to run a shell command will try,
     * and cancelling the whole turn is how a working task looked like an empty one.
     */
    nativeToolPolicy: AntigravityAcpNativeToolPolicy;
    /** Absolute executable path, or `null` for automatic resolution. */
    binaryPath: string | null;
    /** Unix milliseconds of the last completed turn, if any. */
    lastTurnAt?: number;
}
/** Where the settings document lives. */
export declare function antigravityAcpSettingsPath(): string;
/** The defaults a fresh install starts from. */
export declare function defaultAntigravityAcpSettings(): AntigravityAcpSettings;
/**
 * Parse one stored document.
 *
 * A field that is present but of the wrong type is treated as absent rather than
 * as its zero value: a corrupt `enabledModelIds` must not become "every model
 * off", and a corrupt policy field falls back to that policy's own default
 * instead of to whichever value a `=== 'x' ? … : …` happens to have in the
 * negative branch.
 *
 * @param value - Parsed JSON.
 * @returns The settings the document describes, with defaults for anything unreadable.
 */
export declare function parseAntigravityAcpSettings(value: unknown): AntigravityAcpSettings;
/** The same settings document, mirrored in one process's memory. */
export declare class AntigravityAcpSettingsStore {
    private readonly filePath;
    private cached;
    private loading;
    constructor(filePath?: string);
    /** Absolute path of the backing file, for the status card. */
    path(): string;
    /** The last read value without touching disk. */
    status(): AntigravityAcpSettings;
    /** Read the document, caching the result until the next write. */
    read(): Promise<AntigravityAcpSettings>;
    private load;
    /** Replace the whole document. */
    write(settings: AntigravityAcpSettings): Promise<void>;
    /** Apply one patch, keeping every field the patch does not name. */
    update(patch: Partial<AntigravityAcpSettings>): Promise<AntigravityAcpSettings>;
}
//# sourceMappingURL=settings.d.ts.map