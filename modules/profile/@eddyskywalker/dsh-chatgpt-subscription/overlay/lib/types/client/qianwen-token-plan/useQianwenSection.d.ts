import type { QianwenCacheStatsDto, QianwenConnectionDto, QianwenImageDetail, QianwenReasoningEffort, QianwenSettingsUpdateDto, QianwenStatusDto } from '../../shared/qianwen-token-plan-contracts.ts';
export interface QianwenSectionProps {
    onModelChange?: () => void;
}
export declare function qianwenCacheHitRatio(stats: QianwenCacheStatsDto | null): number | null;
export declare function useQianwenSection({ onModelChange }?: QianwenSectionProps): {
    status: QianwenStatusDto | null;
    loading: boolean;
    busy: string | null;
    error: string | null;
    connection: QianwenConnectionDto | null;
    keyValue: string;
    contextDrafts: Record<string, string>;
    savingModel: string | null;
    pixelsDraft: string;
    setKeyValue: import("react").Dispatch<import("react").SetStateAction<string>>;
    setPixelsDraft: import("react").Dispatch<import("react").SetStateAction<string>>;
    setContextDraft: (id: string, draft: string) => void;
    saveKey: () => Promise<void>;
    removeKey: () => Promise<void>;
    testConnection: () => Promise<void>;
    update: (patch: QianwenSettingsUpdateDto, label?: string) => Promise<QianwenStatusDto>;
    toggleModel: (id: string, enabled: boolean) => void;
    setAllModels: (enabled: boolean) => void;
    saveContextWindow: (id: string) => Promise<void>;
    resetContextWindow: (id: string) => Promise<void>;
    resetAllContextWindows: () => Promise<void>;
    savePixels: () => Promise<void>;
    setDefaultEffort: (defaultReasoningEffort: QianwenReasoningEffort | null) => Promise<QianwenStatusDto>;
    setImageDetail: (imageDetail: QianwenImageDetail) => Promise<QianwenStatusDto>;
};
//# sourceMappingURL=useQianwenSection.d.ts.map