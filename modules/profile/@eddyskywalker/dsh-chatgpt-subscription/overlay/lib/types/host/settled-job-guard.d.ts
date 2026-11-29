/**
 * 「已结算后台任务跨回合幂等守卫」——消除子代理/会话中断重唤醒后的假性 `unknown job` 报错。
 *
 * ## 为什么会出现 `unknown job win-bash-...`
 *
 * DSH 内核 `jobs-local` 在 `Agent` 实例卸载（例如主代理调用 `interrupt_agent` 中断可续接
 * 子代理的当前回合）时运行 `disposeOwned(owner)`：
 *
 * 1. 自动终止该 `Agent` 名下的后台进程；
 * 2. 在所属 `session` 日志中落盘一条持久化的 `job/settled` 事件（`status: 'killed'`、
 *    `cause: 'teardown'`）；
 * 3. 调用 `drop()` 将该任务从内存表 `this.store` 中彻底删除。
 *
 * 随后当主代理用 `send_message` 唤醒该可续接会话进入下一回合、模型按规矩调用
 * `job_kill({ job_id })` 或 `job_output({ job_id })` 回收自己之前启动的后台任务时，
 * 内存表已经找不到这个 `job_id`，于是直接抛 `Error: unknown job <id>`——而在未触发
 * `drop()` 的同一生命周期内，`jobs.kill()` 对已终止任务的正常契约原本是返回幂等的
 * `'already-finished'`。
 *
 * ## 做什么、不做什么
 *
 * - 包装 `ctx.jobs` 的 `kill`、`get`、`read`、`wait` 四个按 `job_id` 查询的方法（沿原型链
 *   定位未绑定实现，保留 Cordis `Service` 代理的作用域 `this`）。
 * - 原方法成功时原样返回，快路径零开销；
 * - **仅当**原方法抛出 `unknown job <id>` 且传入了非空 `caller` 会话 id 时，反查该 `caller`
 *   自己的持久会话日志（`snapshotEvents()`）里是否已有同 `jobId` 且归属同一 `caller` 的
 *   `job/settled` 事件：
 *   - 命中则重建只读终态 `JobView`：`kill` 返回 `'already-finished'`，`get`/`wait` 返回该视图，
 *     `read` 返回空增量与该终态视图；
 *   - 未命中或归属其他会话时，原样重抛原错误（不破坏跨会话隔离围栏）。
 * - **不碰** `list`、**不碰**任何工具定义或 `systemPrompt` 段，Kimi Code 前缀缓存零漂移。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/host/settled-job-guard
 */
/** 守卫句柄。 */
export interface SettledJobGuard {
    /** 还原被包装的 `jobs` 方法（幂等）。 */
    dispose(): void;
}
/** 终态后台任务状态集合。 */
type TerminalJobStatus = 'completed' | 'failed' | 'killed';
/** 重建的最小 `JobView` 结构（对齐 `@deepseek-ai/dsh-jobs` 的只读投影契约）。 */
export interface RecoveredJobView {
    readonly id: string;
    readonly kind: string;
    readonly label: string;
    readonly owner: string;
    readonly status: TerminalJobStatus;
    readonly detail?: string;
    readonly startedAt: number;
    readonly finishedAt?: number;
    readonly output: {
        readonly total: number;
        readonly earliest: number;
    };
}
/** 重建的最小 `JobRead` 结构。 */
export interface RecoveredJobRead {
    readonly chunks: readonly never[];
    readonly lossy: false;
    readonly job: RecoveredJobView;
}
/**
 * 从调用方自己的持久会话日志里倒序查找已落盘的 `job/settled` 记录。
 *
 * 严格校验 `owner === caller`：无主或归属其它会话的任务绝不跨会话恢复。
 */
export declare function findSettledJobInSession(session: unknown, jobId: string, caller: string): RecoveredJobView | undefined;
/**
 * 安装「已结算后台任务跨回合幂等守卫」。
 *
 * @param ctx - 宿主上下文。
 * @returns 守卫句柄。
 */
export declare function installSettledJobGuard(ctx: unknown): SettledJobGuard;
export {};
//# sourceMappingURL=settled-job-guard.d.ts.map