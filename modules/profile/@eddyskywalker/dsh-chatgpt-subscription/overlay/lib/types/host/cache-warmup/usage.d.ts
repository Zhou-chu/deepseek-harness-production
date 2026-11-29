/**
 * 缓存用量登记表 —— 有界、只写不读消息、永不抛出。
 *
 * 为什么「永不抛出」是硬性契约：Kimi adapter 在 finally 路径里调用
 * `recordCacheWarmupUsage`。那个位置抛出的任何东西都会顶掉原始异常、把一次失败
 * 伪装成另一次失败，或者让重试/账号轮换逻辑读到半个状态。所以整个函数体被
 * 一层 catch 包住，坏输入、被污染的属性访问、内部容器异常一律降级成中性返回值。
 *
 * 有界：最多 {@link CACHE_WARMUP_DEFAULTS.maxUsageSessions} 个会话，
 * 每个会话最多 {@link CACHE_WARMUP_DEFAULTS.maxUsageReportsPerSession} 条报告。
 * 超出时淘汰最久未活动的会话 / 最旧的报告 —— 内存里只留「最近发生了什么」。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/usage
 */
import { type CacheWarmupUsage } from './contracts.ts';
/** 一个会话的用量状态摘要。 */
export interface CacheWarmupUsageState {
    /** 会话 id。 */
    sessionId: string;
    /** 当前保留的报告条数。 */
    reports: number;
    /** 连续高命中率条数（遇 drift 或低命中率即断）。 */
    consecutiveHits: number;
    /** 最近一次报告的命中率（0-1）。 */
    hitRatio: number;
    /** 最近一次报告时刻。 */
    lastAt?: number;
}
/** 一个会话的登记表条目摘要（供设置页/诊断展示）。 */
export interface CacheWarmupUsageSessionSummary {
    /** 会话 id。 */
    sessionId: string;
    /** 报告条数。 */
    reports: number;
    /** 最近一条报告时刻。 */
    lastAt: number;
    /** 最近一条报告的命中率。 */
    hitRatio: number;
}
/**
 * 一次请求的缓存命中率 = 命中缓存 token / (未命中 token + 命中 token)。
 *
 * 这里的两个字段是**互斥的两半**，不是整体与部分：Kimi/DSH 上报的
 * `inputTokens` 是这次真正送去计算的未命中部分，`cacheReadTokens` 是命中缓存、
 * 没有重算的部分。所以分母必须是两者之和。
 *
 * 用 `cached / inputTokens` 是错的，而且错得很隐蔽：只要命中数接近或超过未命中数，
 * 比值就会 ≥ 1 并被钳成 1，于是「连续两次 ≥ 0.97」的判据在真实流量的**第一次**请求上
 * 就成立，预热期形同不存在 —— 这正好是这套预算想防的那件事。
 *
 * 也不允许拿 `totalTokens` 当分母：那个字段的构成由上层决定（可能含输出 token、
 * 也可能已经包含缓存部分），用它会让命中率随无关字段漂移。
 *
 * @param usage - 至少含 inputTokens（未命中）与 cacheReadTokens（命中）的用量。
 * @returns 0-1；`input=0` 且 `cached>0` 时为 1；两者都为 0 或非法时为 0。
 */
export declare function cacheWarmupHitRatio(usage: {
    inputTokens: number;
    cacheReadTokens: number;
}): number;
/**
 * 判断一条报告是否算作「预热命中」（双轨判据）：
 *
 * 1. **第一轨（比例轨）**：`hitRatio >= 0.97`；
 * 2. **第二轨（前缀完整延续轨）**：解决短会话的分母效应（如 `1792 cached + 84 input = 95.52%`）。
 *    当本轮 `cacheReadTokens >= 1024`（已形成实质缓存前缀）、存在紧邻的上一条无真实漂移报告、
 *    本轮命中缓存没有比上一轮缩水（`cacheReadTokens >= previous.cacheReadTokens`），
 *    且本轮新增未命中部分 `inputTokens <= 256`（一个缓存块的正常尾巴）时，同样视为有效命中。
 */
export declare function isWarmupHitReport(report: CacheWarmupUsage, previous?: CacheWarmupUsage): boolean;
export declare function consecutiveWarmupHits(reports: readonly CacheWarmupUsage[]): number;
/**
 * 登记一次用量报告。
 *
 * **total function**：任何输入、任何内部异常都不抛出，最差返回一份中性状态。
 * 有副作用（更新有界登记表），但不触碰消息、不发起请求、不改变请求参数。
 * @param input - 用量报告。
 * @returns 该会话登记之后的状态摘要。
 */
export declare function recordCacheWarmupUsage(input: CacheWarmupUsage): CacheWarmupUsageState;
/**
 * 读一个会话的报告（从旧到新），不抛出。
 * @param sessionId - 会话 id。
 * @returns 报告副本；没有或读不到时为空数组。
 */
export declare function cacheWarmupUsageReports(sessionId: string, provider?: string): readonly CacheWarmupUsage[];
/**
 * 列出所有有报告的会话，按最近活动倒序；不抛出。
 * @returns 会话摘要数组。
 */
export declare function cacheWarmupUsageSessions(): CacheWarmupUsageSessionSummary[];
/**
 * 清空登记表。**只用于测试**：生产路径没有任何调用点。
 */
export declare function resetCacheWarmupForTests(): void;
//# sourceMappingURL=usage.d.ts.map