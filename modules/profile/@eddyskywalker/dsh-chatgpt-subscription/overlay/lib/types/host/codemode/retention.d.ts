/**
 * 常驻执行环境的生命周期与会话级调用协调（对齐内核 `ptc.ts` 与 `PtcCalls`）。
 *
 * 部署把 `@deepseek-ai/dsh-ptc-runtime-node` 配成 `executionMode: persistent-in-memory` 时，
 * 同一个 agent 的多次 `code_run` 会共用一个常驻 REPL：顶层变量、函数与 `import` 的模块
 * 跨调用存活。可以不去用，但**不能只注册不释放**——常驻环境没有空闲过期，忘了释放会让子进程
 * 活到进程结束。
 *
 * 所以这里把「传了 owner」与「注册了释放」写进同一个动作：结构性无法表达「传了却没释放」。
 * 清理有三条路，覆盖所有生命周期终点与显式重置：
 *
 * 1. 挂在 **agent.ctx** 上的释放（对齐 `ptc.ts` 的 `stateOwners`）：展开 Cordis 包装链后按原初
 *    runtime provider 去重登记 `agent.ctx.effect`，即使本包早已卸载，agent 销毁也会释放它的环境；
 * 2. 挂在**插件**上的 teardown：卸载或热重载本包时先中止并排空在飞调用，再释放所有遗留环境；
 * 3. 会话级 `PtcCalls` 协调：新调用进入前等待同会话已取消的前序调用与进行中的 `reset` 彻底排空，
 *    避免前一次取消的收尾清理撞上后一次调用的 `assertIdle()`。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/host/codemode/retention
 */
import { type ActiveRunHandle, type PtcRuntimeLike } from './transport.ts';
/** 常驻环境管理与会话调用协调句柄。 */
export interface CodemodeRetention {
    /** 取一个 agent 的 owner（缺省用 agent 本身，并在 `agent.ctx` 上登记一次释放 effect）。 */
    owner(agent: unknown): object;
    /** 释放一个 owner 的常驻环境（默认吞异常幂等；`strict: true` 供 `reset()` 原样上抛失败）。 */
    release(owner: object, options?: {
        readonly strict?: boolean;
    }): Promise<void>;
    /** 新调用进入前等待同会话已 abort 的前序调用及进行中的 reset 排空（对齐 `PtcCalls.run`）。 */
    awaitPredecessors(agent: unknown, signal: AbortSignal): Promise<void>;
    /** 登记一只在飞运行；返回的 disposer 必须在 `lane.drain()` 完成后调用以唤醒后续等待者。 */
    trackRun(run: ActiveRunHandle): () => void;
    /** 会话的 `sandbox/mode` 事件监听器：中止生效模式已不匹配的在飞运行。 */
    cancelOnModeChange(session: unknown, event: unknown): void;
    /** 重置指定会话的常驻环境（对齐 `PtcCalls.reset`）；失败时阻塞该会话后续运行直至重试成功。 */
    reset(agent: unknown, notify?: () => void): Promise<void>;
    /** 中止并排空所有在飞调用与重置，释放所有遗留环境（插件卸载时调用）。 */
    dispose(): Promise<void>;
}
/**
 * 造一个常驻环境与会话调用协调管理器。
 *
 * @param runtimeOf - 读当前运行时的函数（每次调用重读，运行时可能晚于本插件挂载）。
 * @returns 管理句柄。
 */
export declare function createRetention(runtimeOf: () => PtcRuntimeLike | undefined): CodemodeRetention;
/**
 * 一个会话的身份键（优先用 `session.id`，无 id 时退回会话对象本身）。
 */
export declare function sessionKeyOf(value: unknown): unknown;
//# sourceMappingURL=retention.d.ts.map