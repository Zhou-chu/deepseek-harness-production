import type { QianwenModelOption, QianwenReasoningEffort } from '../../shared/qianwen-token-plan-contracts.ts';
export type QianwenPlanAvailability = 'personal-and-team' | 'team-only';
export interface QianwenModelEntry {
    id: string;
    name: string;
    availability: QianwenPlanAvailability;
    automaticRouting: boolean;
    defaultContextWindow: number;
    defaultMaxTokens: number;
    maxOutputTokens: number;
    reasoningEfforts: readonly QianwenReasoningEffort[];
    thinkingDisableable: boolean;
    supportsImages: boolean;
    supportsVideo: boolean;
    supportsExplicitCache: boolean;
    supportsCoTSummary: boolean;
    supportsVisualBudget: boolean;
    description: string | null;
}
export declare const QIANWEN_MODEL_CATALOG: readonly QianwenModelEntry[];
export declare const DEFAULT_VISIBLE_MODEL_IDS: readonly string[];
export declare function resolveQianwenModel(id: string): QianwenModelEntry;
export declare function describeQianwenModel(item: QianwenModelEntry): string;
export declare function catalogModelOptions(settings?: {
    enabledModelIds?: readonly string[] | null;
    contextWindowOverrides?: Readonly<Record<string, number>>;
}): QianwenModelOption[];
//# sourceMappingURL=model-catalog.d.ts.map