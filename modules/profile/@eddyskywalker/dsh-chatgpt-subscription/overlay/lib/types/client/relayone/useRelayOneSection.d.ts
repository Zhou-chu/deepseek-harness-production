import type { RelayOneConnectionDto, RelayOneReasoningEffort, RelayOneSettingsUpdateDto, RelayOneStatusDto } from '../../shared/relayone-contracts.ts';
export interface RelayOneSectionProps {
    onModelChange?: () => void;
}
export declare function useRelayOneSection({ onModelChange }?: RelayOneSectionProps): {
    status: RelayOneStatusDto | null;
    loading: boolean;
    busy: string | null;
    error: string | null;
    connection: RelayOneConnectionDto | null;
    keyValue: string;
    contextDrafts: Record<string, string>;
    savingModel: string | null;
    setKeyValue: import("react").Dispatch<import("react").SetStateAction<string>>;
    setContextDraft: (id: string, draft: string) => void;
    saveKey: () => Promise<void>;
    removeKey: () => Promise<void>;
    testConnection: () => Promise<void>;
    refreshCatalog: () => Promise<void>;
    update: (patch: RelayOneSettingsUpdateDto, label?: string) => Promise<RelayOneStatusDto>;
    toggleModel: (id: string, enabled: boolean) => void;
    setAllModels: (enabled: boolean) => void;
    saveContextWindow: (id: string) => Promise<void>;
    resetContextWindow: (id: string) => Promise<void>;
    resetAllContextWindows: () => Promise<void>;
    setDefaultEffort: (defaultReasoningEffort: RelayOneReasoningEffort | null) => Promise<RelayOneStatusDto>;
    setImageModel: (imageModel: string | null) => Promise<RelayOneStatusDto>;
    setVideoModel: (videoModel: string | null) => Promise<RelayOneStatusDto>;
};
//# sourceMappingURL=useRelayOneSection.d.ts.map