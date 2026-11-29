/** 守卫的选项。 */
export interface ToolResultPrunerGuardOptions {
    /**
     * 命中即整场跳过修剪的 provider 名单。
     *
     * 省略时用入口模块的默认值（`['kimi-code', 'minimax-code']`）。
     */
    skipProviders?: readonly string[];
}
/** 守卫句柄。 */
export interface ToolResultPrunerGuard {
    /** 还原被包装的 `pruneSession` 并移除事件监听；可重复调用。 */
    dispose(): void;
    /**
     * 立刻尝试包装一个修剪器实例。
     *
     * @param pruner - 候选实例（结构探测，不看类身份）。
     * @returns 本次是否真的包上了（已包过、不是修剪器、已销毁都为 `false`）。
     */
    wrapPruner(pruner: unknown): boolean;
}
/**
 * 安装跨 preset 守卫。
 *
 * 安装时会立刻扫一次（覆盖"守卫晚于修剪器挂载"），随后靠 `agent/pre-step` 与
 * `agent/request-error` 覆盖"修剪器晚于守卫挂载"。
 *
 * @param ctx - 宿主上下文（结构探测；传入非对象时只返回一个空守卫）。
 * @param options - 守卫选项。
 * @returns 可销毁的句柄。
 */
export declare function installToolResultPrunerGuard(ctx: unknown, options?: ToolResultPrunerGuardOptions): ToolResultPrunerGuard;
export default installToolResultPrunerGuard;
//# sourceMappingURL=tool-result-pruner-guard.d.ts.map