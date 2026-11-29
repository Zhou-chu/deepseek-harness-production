/** 压缩服务的名字（`ctx.reflect.store` 与 `ctx.get` 都用它）。 */
export declare const COMPACTION_SERVICE_NAME = "compaction";
/** 受策略保护的 provider。 */
export declare const KIMI_COMPACTION_PROVIDER = "kimi-code";
/**
 * Kimi Code 的压缩预算。
 *
 * - `retainTokens: 8192`：压缩后逐字保留的尾巴，替代默认的 16% 比例
 *   （一条 256k 会话上就是 ~41k → ~8k）。
 * - `thresholdRatio: 0.85`：更早触发压缩，别等溢出。
 * - `headroomTokens: 32768`：留给「还来得及压缩」的余量减半。
 * - `maxTokens: 32768`：摘要调用自身的输出上限。
 */
export declare const KIMI_COMPACTION_POLICY_DEFAULTS: Readonly<{
    thresholdRatio: 0.85;
    headroomTokens: 32768;
    retainTokens: 8192;
    maxTokens: 32768;
    compactionRetries: 1;
    maxOverflowRetries: 1;
}>;
/** 预置的 Kimi Code 模型 id。 */
export declare const KIMI_CODE_MODELS: readonly string[];
/** 守卫选项。 */
export interface CompactionPolicyGuardOptions {
    /** 受保护的 provider；省略时用 `kimi-code`。 */
    provider?: string;
    /** 触发压缩的水位比例。 */
    thresholdRatio?: number;
    /** 压力余量（token）。 */
    headroomTokens?: number;
    /** 压缩后逐字保留的尾巴（token）。 */
    retainTokens?: number;
    /** 摘要调用自身的输出上限（token）。 */
    maxTokens?: number;
}
/** 守卫句柄。 */
export interface CompactionPolicyGuard {
    /** 还原所有被改写的引擎并移除事件监听；可重复调用。 */
    dispose(): void;
    /**
     * 立刻尝试改写一个压缩引擎。
     *
     * @param engine - 候选引擎（结构探测，不看类身份）。
     * @returns 本次是否真的改写了（已改过、不是压缩引擎都为 `false`）。
     */
    patchEngine(engine: unknown): boolean;
}
/**
 * 装一台「压缩策略守卫」。
 *
 * @param ctx - 宿主上下文（结构探测；传入非对象时只返回一个空守卫）。
 * @param options - 守卫选项。
 * @returns 可销毁的句柄。
 */
export declare function installCompactionPolicyGuard(ctx: unknown, options?: CompactionPolicyGuardOptions): CompactionPolicyGuard;
export default installCompactionPolicyGuard;
//# sourceMappingURL=compaction-policy-guard.d.ts.map