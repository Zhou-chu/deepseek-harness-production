/**
 * 「调度账本」的宿主装配：一次性注册只读工具 + 装一台执行期守卫。
 *
 * ## 装配纪律
 *
 * - 工具**一次性注册**：描述与参数表是编译期常量，会话中途不会多一个或少一个
 *   工具，模型的工具记忆与 Kimi 的前缀缓存都不受影响。
 * - 守卫只走 `ctx.tools.guard()`：工具声明面一个字节都不改。
 * - **不登记任何投影**：账本直接折会话日志（快照或按序号读），所以老宿主没有
 *   投影服务时功能照样完整。
 * - 开关复用现有的 `dispatchExecutionGuard` 设置，不新增设置项。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/index
 */
import { type DispatchLedgerCache, type DispatchLedgerSessionLike, type DispatchLedgerSessions } from './guard.ts';
import { DISPATCH_LEDGER_TOOL } from './tool.ts';
import type { DispatchPolicyDescriptor } from './policy.ts';
/** 宿主装配选项。 */
export interface DispatchLedgerHostOptions {
    /** 当前是否启用（每次执行都重读）。 */
    readonly enabled?: () => boolean;
    /** 会话注册表（缺席时 tree 范围退化为当前会话）。 */
    readonly sessions?: () => DispatchLedgerSessions | undefined;
    /** 当前会话的策略描述符；缺省时按会话自己记录的路由算。 */
    readonly policyFor?: (session: DispatchLedgerSessionLike) => DispatchPolicyDescriptor | undefined;
    /** 视为"派发"的工具名。 */
    readonly dispatchTools?: readonly string[];
    /** 共享的折叠缓存（缺省时新建一个）。 */
    readonly cache?: DispatchLedgerCache;
    /**
     * 当前环境的提示词修订号。
     *
     * 由宿主在**装配时**算好（对 preset 的稳定序列化文本取摘要）并注入：模型
     * 只能从工具的 self 结果里把它抄进头部，不允许自拟。守卫用同一个值校验
     * 派发头。
     */
    readonly promptRef?: string;
}
/**
 * 把一份任意结构的对象序列化成**稳定文本**。
 *
 * 键按字典序排序，所以同一份内容在任何进程、任何代次宿主上都得到逐字相同
 * 的文本；§JSON.stringify§ 不排序，靠它算出来的摘要会随字面量的键顺序漂移。
 * @param value - 候选值。
 * @returns 稳定文本。
 */
export declare function canonicalPromptSourceText(value: unknown): string;
/**
 * 装上调度账本：只读工具 + 执行期守卫。
 * @param ctx - 宿主上下文。
 * @param options - 装配选项。
 * @returns 拆除装配的函数。
 */
export declare function installDispatchLedger(ctx: unknown, options?: DispatchLedgerHostOptions): () => void;
export { DISPATCH_LEDGER_TOOL };
//# sourceMappingURL=index.d.ts.map