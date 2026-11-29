import type { CredentialStore } from '../token-store.ts';
import { type ContextWindowOverridePatch } from '../common/context-window-overrides.ts';
import { type RelayOneReasoningEffort } from '../../shared/relayone-contracts.ts';
export interface RelayOneCredentials {
    apiKey: string;
    authenticatedAt: number;
}
export interface RelayOneSettings {
    enabled: boolean;
    /** null = every currently accessible chat model; [] = explicitly none. */
    enabledModelIds: string[] | null;
    contextWindowOverrides: Record<string, number>;
    defaultReasoningEffort: RelayOneReasoningEffort | null;
    imageModel: string | null;
    videoModel: string | null;
}
export interface RelayOneSettingsPatch {
    enabled?: boolean;
    enabledModelIds?: string[];
    contextWindowOverrides?: ContextWindowOverridePatch;
    defaultReasoningEffort?: RelayOneReasoningEffort | null;
    imageModel?: string | null;
    videoModel?: string | null;
}
export declare function parseRelayOneCredentials(value: unknown): RelayOneCredentials;
export declare function relayOneCredentialPath(): string;
export declare function relayOneSettingsPath(): string;
export declare function relayOneCredentialFingerprint(credentials: RelayOneCredentials): string;
export declare class RelayOneCredentialStore {
    private readonly filePath;
    private readonly backend;
    constructor(filePath?: string, backend?: CredentialStore<RelayOneCredentials>);
    path(): string;
    read(): Promise<RelayOneCredentials | null>;
    write(credentials: RelayOneCredentials): Promise<void>;
    delete(): Promise<void>;
}
export declare function defaultRelayOneSettings(): RelayOneSettings;
export declare function parseRelayOneSettings(value: unknown): RelayOneSettings;
export declare function mergeRelayOneSettings(current: RelayOneSettings, patch: RelayOneSettingsPatch): RelayOneSettings;
export declare class RelayOneSettingsStore {
    private readonly filePath;
    constructor(filePath?: string);
    path(): string;
    read(): Promise<RelayOneSettings>;
    write(settings: RelayOneSettings): Promise<void>;
    updateSettings(patch: RelayOneSettingsPatch): Promise<RelayOneSettings>;
}
//# sourceMappingURL=token-store.d.ts.map