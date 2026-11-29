/** 守卫交回的句柄。 */
export interface PlanModeCacheGuard {
    /** 摘掉本守卫挂上的全部东西（幂等）。 */
    dispose(): void;
}
/**
 * 装一台「计划模式缓存守卫」。
 *
 * 幂等性问题留给调用方：同一个 ctx 装两次会得到两条监听器（它们互相之间是幂等的，
 * 只是多一份工作），所以宿主入口应当只装一次。
 * @param ctx - 宿主上下文（结构化：老代 ctx 也认）。
 * @returns 句柄，dispose 摘掉全部挂载。
 */
export declare function installPlanModeCacheGuard(ctx: unknown): PlanModeCacheGuard;
export default installPlanModeCacheGuard;
//# sourceMappingURL=plan-mode-cache-guard.d.ts.map