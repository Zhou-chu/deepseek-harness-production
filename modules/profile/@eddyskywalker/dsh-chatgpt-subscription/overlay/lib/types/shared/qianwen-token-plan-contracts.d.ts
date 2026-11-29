/**
 * Public host/client contract for the Qwen Token Plan line.
 *
 * No API key, encrypted thinking payload, or request body crosses this boundary.
 * Upstream facts are sourced from the official Qianwen documentation recorded in
 * docs/qianwen-token-plan-line-plan.md.
 */
export declare const QIANWEN_TOKEN_PLAN_PROVIDER_ID = "qianwen-token-plan";
export declare const QIANWEN_TOKEN_PLAN_PROVIDER_NAME = "Qwen Token Plan\uFF08\u5343\u95EE\uFF09";
export declare const QIANWEN_TOKEN_PLAN_ROUTE_PREFIX = "/qianwen-token-plan/api";
export type QianwenReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export declare const QIANWEN_REASONING_EFFORTS: readonly QianwenReasoningEffort[];
export declare function isQianwenReasoningEffort(value: unknown): value is QianwenReasoningEffort;
export type QianwenCacheTtl = '5m' | '1h';
export declare const QIANWEN_CACHE_TTLS: readonly QianwenCacheTtl[];
export declare function isQianwenCacheTtl(value: unknown): value is QianwenCacheTtl;
export type QianwenImageDetail = 'low' | 'auto' | 'high';
export declare const QIANWEN_IMAGE_DETAILS: readonly QianwenImageDetail[];
export declare function isQianwenImageDetail(value: unknown): value is QianwenImageDetail;
export interface QianwenModelOption {
    id: string;
    name: string;
    availability: 'personal-and-team' | 'team-only';
    automaticRouting: boolean;
    hint: string;
    enabled: boolean;
    defaultContextWindow: number;
    contextWindow: number;
    defaultMaxTokens: number;
    maxOutputTokens: number;
    reasoningEfforts: readonly QianwenReasoningEffort[];
    thinkingDisableable: boolean;
    supportsImages: boolean;
    supportsVideo: boolean;
    supportsExplicitCache: boolean;
    supportsCoTSummary: boolean;
    description: string | null;
}
export interface QianwenSettingsUpdateDto {
    enabled?: boolean;
    /** A stored empty array is an explicit all-off selection. */
    enabledModelIds?: string[];
    /** Null removes one override and restores the catalog default. */
    contextWindowOverrides?: Record<string, number | null>;
    /** Null omits the wire field and uses the upstream default. */
    defaultReasoningEffort?: QianwenReasoningEffort | null;
    cacheEnabled?: boolean;
    cacheTtl?: QianwenCacheTtl;
    thinkingSummary?: boolean;
    imageDetail?: QianwenImageDetail;
    maxPixels?: number | null;
}
export interface QianwenCacheStatsDto {
    requests: number;
    missedInputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    cacheWrite5mTokens: number;
    cacheWrite1hTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    encryptedReplays: number;
    missingEncryptedContent: number;
}
export interface QianwenStatusDto {
    providerId: typeof QIANWEN_TOKEN_PLAN_PROVIDER_ID;
    enabled: boolean;
    authenticated: boolean;
    hasCredentials: boolean;
    storagePath: string;
    models: QianwenModelOption[];
    contextWindowOverrides: Record<string, number>;
    defaultReasoningEffort: QianwenReasoningEffort | null;
    cacheEnabled: boolean;
    cacheTtl: QianwenCacheTtl;
    thinkingSummary: boolean;
    imageDetail: QianwenImageDetail;
    maxPixels: number | null;
    cacheStats?: QianwenCacheStatsDto;
    cacheHint?: {
        idleMs: number;
        totalTokens: number;
    };
    serving: boolean;
    conflict: string | null;
}
export interface QianwenConnectionDto {
    connected: boolean;
    latencyMs: number;
    model: string | null;
    checkedAt: number;
    error?: string;
}
//# sourceMappingURL=qianwen-token-plan-contracts.d.ts.map