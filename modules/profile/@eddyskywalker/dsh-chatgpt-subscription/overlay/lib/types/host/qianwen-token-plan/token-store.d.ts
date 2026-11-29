import type { CredentialStore } from '../token-store.ts';
import { type ContextWindowOverridePatch } from '../common/context-window-overrides.ts';
import type { QianwenCacheTtl, QianwenImageDetail, QianwenReasoningEffort } from '../../shared/qianwen-token-plan-contracts.ts';
export interface QianwenCredentials {
    apiKey: string;
    authenticatedAt: number;
}
export interface QianwenSettings {
    enabled: boolean;
    enabledModelIds: string[] | null;
    selectionVersion: number;
    contextWindowOverrides: Record<string, number>;
    defaultReasoningEffort: QianwenReasoningEffort | null;
    cacheEnabled: boolean;
    cacheTtl: QianwenCacheTtl;
    thinkingSummary: boolean;
    imageDetail: QianwenImageDetail;
    maxPixels: number | null;
}
export interface QianwenSettingsPatch {
    enabled?: boolean;
    enabledModelIds?: string[];
    contextWindowOverrides?: ContextWindowOverridePatch;
    defaultReasoningEffort?: QianwenReasoningEffort | null;
    cacheEnabled?: boolean;
    cacheTtl?: QianwenCacheTtl;
    thinkingSummary?: boolean;
    imageDetail?: QianwenImageDetail;
    maxPixels?: number | null;
}
export declare function parseQianwenCredentials(value: unknown): QianwenCredentials;
export declare function credentialPath(): string;
export declare function modelSettingsPath(): string;
export declare class QianwenCredentialStore {
    private readonly filePath;
    private readonly backend;
    constructor(filePath?: string, backend?: CredentialStore<QianwenCredentials>);
    path(): string;
    read(): Promise<QianwenCredentials | null>;
    write(credentials: QianwenCredentials): Promise<void>;
    delete(): Promise<void>;
}
export declare const QIANWEN_SELECTION_VERSION = 2;
export declare function defaultQianwenSettings(): QianwenSettings;
export declare function parseQianwenSettings(value: unknown): QianwenSettings;
export declare function mergeQianwenSettings(current: QianwenSettings, patch: QianwenSettingsPatch): QianwenSettings;
export declare class QianwenSettingsStore {
    private readonly filePath;
    private migration;
    constructor(filePath?: string);
    path(): string;
    read(): Promise<QianwenSettings>;
    write(settings: QianwenSettings): Promise<void>;
    updateSettings(patch: QianwenSettingsPatch): Promise<QianwenSettings>;
}
//# sourceMappingURL=token-store.d.ts.map