import type { QianwenCacheStatsDto } from '../../shared/qianwen-token-plan-contracts.ts';
export interface QianwenCacheUsage {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    cacheWrite5mTokens: number;
    cacheWrite1hTokens: number;
    reasoningTokens: number;
    encryptedReplays: number;
    missingEncryptedContent: number;
}
export declare function recordQianwenCacheUsage(usage: QianwenCacheUsage): void;
export declare function readQianwenCacheStats(): QianwenCacheStatsDto | undefined;
export declare function resetQianwenCacheStats(): void;
export declare function qianwenPromptTokens(usage: Pick<QianwenCacheUsage, 'inputTokens' | 'cacheReadTokens' | 'cacheWriteTokens'>): number;
//# sourceMappingURL=cache-stats.d.ts.map