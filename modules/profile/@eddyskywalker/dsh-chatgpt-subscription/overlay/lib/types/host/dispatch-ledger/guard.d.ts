/**
 * 「调度账本」的**执行期守卫**。
 *
 * ## 它站在哪儿
 *
 * 只用 `ctx.tools.guard(exec => string | undefined)` 这一条执行期接缝：
 * 工具声明面一个字节都不改，Kimi Code 的前缀缓存不会因为这个守卫重建一次。
 * 守卫在 pre-execute 之后、派发之前跑；拒绝会变成 `isError` 的工具结果，
 * 正文是 `Error: <reason>`。
 *
 * ## 拒绝文案格式（跨代次宿主可判定）
 *
 * 所有拒绝一律以 `DISPATCH_LEDGER_V2:<CODE>:` 开头。账本折叠靠**结果内容
 * 文本**识别"这次尝试是被守卫拒的"（原生走 tool/result 的 message.content，
 * PTC 走 tool/ptc-dispatch 的 content），所以这个前缀是跨代次宿主都能用的
 * 判据。
 *
 * ## 只拒能证明的违规
 *
 * - 没有头部 → **放行**（旧消息降级审计），不拦。
 * - 头部显式损坏 → 拒（解析不了就没有去重依据）。
 * - 读不出来的状态 → 放行 + 审计。宁可漏放，也不误伤。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/guard
 */
import { type MandateHeader } from './header.ts';
import { type SessionLike } from './binding.ts';
import { type DispatchLedgerEventLike, type DispatchLedgerState } from './ledger.ts';
import { type DispatchPolicyDescriptor, type DispatchPolicyRoute } from './policy.ts';
/** 守卫的拒绝码。 */
export type DispatchDenialCode = 'MANDATE_MALFORMED' | 'MANDATE_KIND' | 'MANDATE_DUPLICATE' | 'MANDATE_BRIEF_BUSY' | 'MANDATE_LINEAGE_REQUIRED' | 'MANDATE_LINEAGE' | 'MANDATE_POLICY_STALE' | 'MANDATE_VERSION' | 'MANDATE_NOT_PARENT' | 'MANDATE_NOT_CHILD' | 'MANDATE_GRANT_EXCEEDS' | 'MANDATE_NOT_HELD' | 'MANDATE_LEDGER_FULL';
/** 一次工具执行（守卫只读这些）。 */
export interface DispatchGuardExecution {
    /** 工具名。 */
    readonly name?: unknown;
    /** 已解析的参数。 */
    readonly arguments?: unknown;
    /** 调用方 agent。 */
    readonly agent?: unknown;
    /** 本次调用的 id（宿主在守卫之前就把调用写进了日志）。 */
    readonly callId?: unknown;
}
/** 守卫读到的会话视图。 */
export interface DispatchLedgerSessionLike extends SessionLike {
    /** 当前日志水位。 */
    readonly seq?: unknown;
    /** 按序号读一条事件。 */
    eventAt?(seq: number): DispatchLedgerEventLike | undefined;
}
/** 会话注册表（结构化；老宿主可能只有 get）。 */
export interface DispatchLedgerSessions {
    /** 按 id 取一个会话。 */
    get(id: string): DispatchLedgerSessionLike | undefined;
    /** 列出全部会话（one-shot 候选的来源）。 */
    list?(): readonly DispatchLedgerSessionLike[];
}
/** 守卫选项。 */
export interface DispatchLedgerGuardOptions {
    /** 当前是否启用拦截（每次执行都重读）。 */
    readonly enabled?: () => boolean;
    /** 会话注册表；缺席时只做能证明的校验。 */
    readonly sessions?: () => DispatchLedgerSessions | undefined;
    /** 当前会话的策略描述符；缺席时跳过策略校验。 */
    readonly policyFor?: (session: DispatchLedgerSessionLike) => DispatchPolicyDescriptor | undefined;
    /**
     * 当前环境的提示词修订号（由宿主注入）。
     *
     * 派发头的 §prompt_ref§ 必须与它一致：模型只允许从 self 结果里抄，不允许
     * 自拟。未注入时跳过这条校验（standalone 测试宿主）。
     */
    readonly promptRef?: string;
    /** 视为"派发"的工具名。 */
    readonly dispatchTools?: readonly string[];
    /** 共享的折叠缓存。 */
    readonly cache?: DispatchLedgerCache;
    /** 当前时刻（毫秒）；测试用它把预约推进到过期之后。 */
    readonly now?: () => number;
}
/** 默认的派发工具名。 */
export declare const DEFAULT_GUARD_DISPATCH_TOOLS: readonly string[];
/**
 * 造一条拒绝文案。
 * @param code - 拒绝码。
 * @param detail - 可执行的说明。
 * @returns 拒绝文案。
 */
export declare function dispatchDenial(code: DispatchDenialCode, detail: string): string;
/**
 * 进程内的折叠缓存。
 *
 * ## 缓存安全措施
 *
 * 1. **按会话 id 分键**：不同会话的折叠结果互不污染。
 * 2. **水位校验**：只折 seq 大于水位的��件；一旦发现水位不连续（缺口或
 *    倒序），立刻**整段重折**——日志被替换过的情况下宁可多算一次，也不把
 *    一份错的状态当成真的。
 * 3. **容量上限**：最多缓存 N 个会话，超出时淘汰最早写入的那个（Map 保持
 *    插入顺序），内存有界。
 * 4. **只存纯数据**：缓存里只有折叠状态与序号，不持有会话对象的引用，
 *    会话销毁后不会泄漏。
 */
export interface DispatchLedgerCache {
    /** 折出一个会话的账本状态。 */
    fold(session: DispatchLedgerSessionLike): DispatchLedgerState;
    /** 丢弃一个会话的缓存条目。 */
    forget(sessionId: string): void;
    /** 丢弃全部缓存条目。 */
    clear(): void;
    /** 当前缓存的会话数。 */
    size(): number;
}
/**
 * 造一个折叠缓存。
 * @param limit - 最多缓存多少个会话。
 * @returns 缓存。
 */
export declare function createDispatchLedgerCache(limit?: number): DispatchLedgerCache;
/**
 * 读一个会话的允许路由。
 *
 * 会话自己记过就用自己的；没记过就沿 `header.parentSession` 往上找（深度
 * 上限 8，与插件既有的祖先查找同一条路）。找不到就是空清单。
 * @param session - 会话。
 * @param sessions - 会话注册表。
 * @returns 路由清单。
 */
export declare function routesForSession(session: DispatchLedgerSessionLike | undefined, sessions: DispatchLedgerSessions | undefined): DispatchPolicyRoute[];
/**
 * 算出一个会话的策略描述符。
 * @param session - 会话。
 * @param sessions - 会话注册表。
 * @param dispatchTools - 派发工具名。
 * @returns 策略描述符。
 */
export declare function policyForSession(session: DispatchLedgerSessionLike | undefined, sessions: DispatchLedgerSessions | undefined, dispatchTools?: readonly string[]): DispatchPolicyDescriptor;
/**
 * 读一个会话持有的、最后一次的派发 Mandate。
 * @param session - 会话。
 * @returns 头部；没有时 undefined。
 */
export declare function ownMandateOf(session: DispatchLedgerSessionLike | undefined): MandateHeader | undefined;
/**
 * 预约的存活时间：30 分钟。
 *
 * 预约是**兜底**，不是权威：权威是持久账本。预约只用来覆盖"老代没有
 * ptc-start、当前调用还没入账"的那一小段窗口——那段窗口里账本看不见本次
 * 并行调用，防重会漏。窗口一过（TTL 到期），防重只剩账本。
 */
export declare const DISPATCH_RESERVATION_TTL_MS: number;
/** 预约表最多保留多少条。 */
export declare const MAX_DISPATCH_RESERVATIONS = 256;
/** 一条预约。 */
export interface DispatchLedgerReservation {
    /** 签发方（发起派发的会话 id）。 */
    readonly issuer: string;
    /** 命名空间键。 */
    readonly ns: string;
    /** 预约者的调用 id。 */
    readonly callId: string;
    /** 预约时刻（Unix 毫秒）。 */
    readonly at: number;
}
/** 预约表。 */
export interface DispatchLedgerReservations {
    /**
     * 这个命名空间是否已被**别的**调用预约。
     * @param issuer - 签发方会话 id。
     * @param ns - 命名空间键。
     * @param callId - 本次调用 id（自己的预约不算冲突）。
     * @returns 是否冲突。
     */
    conflicts(issuer: string, ns: string, callId: string): boolean;
    /**
     * 这个命名空间当前由哪一次调用预约（没有时 undefined）。
     *
     * 守卫用它判定「这条预约是不是来自一个从未派发出去的调用」——那种预约
     * 只可能属于一次被派发前拒绝的尝试，不能挡住修正后的重试。
     * @param issuer - 签发方会话 id。
     * @param ns - 命名空间键。
     * @returns 预约者的调用 id；没有预约（或已过期）时 undefined。
     */
    holder(issuer: string, ns: string): string | undefined;
    /**
     * 预约一个命名空间（**只有所有校验通过之后**才调用）。
     * @param issuer - 签发方会话 id。
     * @param ns - 命名空间键。
     * @param callId - 本次调用 id。
     */
    reserve(issuer: string, ns: string, callId: string): void;
    /** 当前保留的预约数（过期条目会被顺手清掉）。 */
    size(): number;
    /** 清空预约表。 */
    clear(): void;
}
/**
 * 造一张预约表。
 *
 * 键是 (issuer, ns)：同一个签发方下的同一个命名空间只能被预约一次。
 * 过期条目在每次读写前被顺手清掉；表满时淘汰最早写入的一条。
 * @param options - 容量、TTL 与时钟。
 * @returns 预约表。
 */
export declare function createDispatchLedgerReservations(options?: {
    readonly limit?: number;
    readonly ttlMs?: number;
    readonly now?: () => number;
}): DispatchLedgerReservations;
/**
 * 排除**本次调用自己**之后的容量判定。
 *
 * ## 为什么必须排除自己
 *
 * 宿主在守卫执行**之前**就把这次调用写进了日志（原生 §tool/call§、PTC
 * §tool/ptc-dispatch-start§），所以账本里已经有本次调用建出来的那条 run。
 * 直接拿账本的条数判容量，会把"第 256 条"当成"已经有 256 条"而误拒。
 *
 * 所以这里先把**本次调用自己建的那条 run**（ns 相同且 §createdByCallId§ 是
 * 本次调用）排除掉再数：剩下的条数才是"本次派发之前"的水位。于是恰好第
 * 256 条 run、第 64 个 brief 都放行；**原先**就有 256 run / 64 brief 时才真
 * 判满。
 *
 * 本函数**不改账本**：账本必须忠实保留全部幂等事实，容量判定是读侧的事。
 *
 * @param state - 账本状态。
 * @param brief_id - 本次派发要用的工作项 id。
 * @param currentNs - 本次派发的命名空间键。
 * @param callId - 本次调用的 id。
 * @returns 排除本次调用之后的容量判定。
 */
export declare function dispatchCapacityExcluding(state: DispatchLedgerState, brief_id: string, currentNs: string, callId: string | undefined): {
    readonly runs: number;
    readonly briefs: number;
    readonly isNewBrief: boolean;
    readonly runsFull: boolean;
    readonly briefsFull: boolean;
    readonly full: boolean;
};
/**
 * 校验一次**派发**调用。
 * @param header - 派发头。
 * @param state - 调用方会话的账本状态。
 * @param callId - 本次调用的 id。
 * @param policy - 调用方的策略描述符。
 * @returns 拒绝文案；放行时 undefined。
 */
export declare function checkDispatchMandate(header: MandateHeader, state: DispatchLedgerState, callId: string | undefined, policy: DispatchPolicyDescriptor | undefined, promptRef?: string, reserved?: (ns: string) => boolean): string | undefined;
/**
 * 校验一次**报告**（子 → 父）。
 * @param header - 报告头。
 * @param senderSession - 发件方的会话。
 * @param targetId - 收件方（父）的会话 id。
 * @param targetState - 收件方的账本状态（读不到时 undefined）。
 * @returns 拒绝文案；放行时 undefined。
 */
export declare function checkReportMandate(header: MandateHeader, senderSession: DispatchLedgerSessionLike | undefined, targetId: string, targetState: DispatchLedgerState | undefined): string | undefined;
/**
 * 校验一次**续派**（父 → 子）。
 * @param header - 续派头。
 * @param senderSession - 发件方（owner）的会话。
 * @param targetId - 收件方（子）的会话 id。
 * @param targetSession - 收件方的会话（读不到时 undefined）。
 * @param senderState - 发件方的账本状态。
 * @returns 拒绝文案；放行时 undefined。
 */
export declare function checkSteerMandate(header: MandateHeader, senderSession: DispatchLedgerSessionLike | undefined, targetId: string, targetSession: DispatchLedgerSessionLike | undefined, senderState: DispatchLedgerState): string | undefined;
/**
 * 造一台调度账本守卫。
 * @param options - 守卫选项。
 * @returns 守卫函数。
 */
export declare function createDispatchLedgerGuard(options: DispatchLedgerGuardOptions): (execution: DispatchGuardExecution) => string | undefined;
/**
 * 装一台调度账本守卫。
 *
 * 只用 `ctx.tools.guard()`：工具声明面一个字节都不改。
 * @param ctx - 宿主上下文。
 * @param options - 守卫选项。
 * @returns 注销守卫的函数；宿主没有 guard 接缝时是一个空操作。
 */
export declare function installDispatchLedgerGuard(ctx: unknown, options?: DispatchLedgerGuardOptions): () => void;
//# sourceMappingURL=guard.d.ts.map