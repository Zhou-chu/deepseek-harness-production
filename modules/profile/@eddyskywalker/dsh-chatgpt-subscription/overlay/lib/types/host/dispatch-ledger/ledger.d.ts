/**
 * 「调度账本」：把**持久会话日志**折成一份可审计的派发账本。
 *
 * ## 它折的是什么
 *
 * 账本不写任何新事件（会话事件类型是封闭词表，加一种新类型会让旧读者拒绝
 * 重建整个会话），它只是**折叠**已经存在的事件：
 *
 * - `tool/call`（原生调用）与 `tool/ptc-dispatch-start` / `tool/ptc-dispatch`
 *   （PTC 模式）——一次**派发尝试**；
 * - `tool/result` / `tool/ptc-dispatch`——同一次尝试的**结局**；
 * - `agent/inbox/spliced`——子代理**报告**落到 owner 会话。
 *
 * ## 命名空间占用
 *
 * 命名空间 = (brief_id, run_id, idem)。它由**第一次真正执行（或确实派发出去）**
 * 的尝试占用，此后**不可复用**——不管那次运行后来是完成了还是被释放了。
 * `released` 只解禁 **brief**（同一个工作项可以开新的一次运行），不解禁命名空间。
 * 所以重做一件事要换新的 `run_id` 与新的 `idem`。
 *
 * **例外：派发前就被拒的尝试不占用命名空间。** 判据是 {@link classifyToolOutcome}
 * 能证明这次调用根本没有落地——账本自己的 `DISPATCH_LEDGER_V2:` 拒绝，以及本插件
 * 模型选择守卫的 `subagent model selection:` 拒绝。它们把运行置为 `denied`，
 * 而 `denied` 的运行允许同一命名空间再收一次修正后的尝试：否则"第一次调用形状
 * 写错了"会永久烧掉这个命名空间，模型改对之后必然撞 `MANDATE_DUPLICATE`，
 * 一步错误变成一整轮派不出去（`session-9e27d9f1` 实测四次尝试全部落空）。
 *
 * ## attempt 层与聚合
 *
 * 一次尝试的结局可能丢失（崩溃、宿主没写、留存策略），所以状态不是挂在
 * "这次派发"上，而是挂在**一组 attempt**上：
 *
 * - `succeeded` > 0 → booked（子代理真的建起来了）
 * - 否则 `unknown` > 0 → booked 且**未结算**（绝不自动释放）
 * - 否则 `tool_error` > 0 → released（派发本身失败）
 * - 否则全是 `guard_denied` → denied（从未派发出去）
 *
 * **`guard_denied` 不参与"释放"判定**。这就是"第二次并行调用被守卫拒掉"不会
 * 把第一次仍在 booked 的运行释放掉的原因；只有**全部**尝试都是被守卫拒的
 * （`denied`）才说明这个运行从未派发出去。
 *
 * 展示的 attempt 列表最多 {@link MAX_ATTEMPTS_SHOWN} 条，但**聚合计数另存**
 * 在 `attemptTotals` 里——截断展示不会改变状态。
 *
 * ## 保守方向
 *
 * 读不出来的状态一律往"仍被占用"上取：结局丢失 → unknown → 键继续占着，
 * 同命名空间重派被拒。这条规则让**重启**不需要任何特殊处理：重启前后看见的
 * 是同一份日志，判定自然一致。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/ledger
 */
import { z } from 'zod';
import { type SessionLike } from './binding.ts';
/** 折叠状态的持久化版本。字段结构或折叠语义一变就 +1。 */
export declare const DISPATCH_LEDGER_STATE_VERSION = 2;
/** 一个会话里最多保留多少条运行记录。 */
export declare const MAX_RUNS_PER_SESSION = 256;
/** 一个会话里最多保留多少个工作项。 */
export declare const MAX_BRIEFS_PER_SESSION = 64;
/** 展示用的 attempt 上限（聚合计数不受它影响）。 */
export declare const MAX_ATTEMPTS_SHOWN = 8;
/** 一条运行保留的历史状态上限。 */
export declare const MAX_RELEASED_HISTORY = 4;
/** 尚未结算的 attempt 上限（同时在飞的派发）。 */
export declare const MAX_PENDING_ATTEMPTS = 512;
/** 默认承认的派发工具名。 */
export declare const DEFAULT_DISPATCH_TOOLS: readonly string[];
/** 守卫拒绝文案的统一前缀。 */
export declare const DISPATCH_GUARD_DENIAL_PREFIX = "DISPATCH_LEDGER_V2";
/**
 * 模型选择守卫（{@link ../subagent-model-authorization.ts}）那族拒绝的文案前缀。
 *
 * 那族守卫在派发**之前**就拒（{@link ../subagent-model-authorization.ts} 的
 * `inheritOverrideReason` 等理由全部以这句开头），所以它和账本自己的拒绝一样，
 * 证明这次调用从未落地。识别它，运行才会落到 `denied`，被拒的命名空间才有
 * 机会接收修正后的重试。
 */
export declare const SUBAGENT_SELECTION_DENIAL_PREFIX = "subagent model selection:";
/** 模型选择守卫拒绝时记下的拒绝码。 */
export declare const SUBAGENT_SELECTION_DENIAL_CODE = "SUBAGENT_MODEL_SELECTION";
/** 一次尝试的结局。 */
export type AttemptOutcome = 'succeeded' | 'tool_error' | 'guard_denied' | 'unknown';
/** 一条运行的状态。 */
export type RunState = 'booked' | 'completed' | 'blocked' | 'released' | 'denied';
/** 运行被释放的原因。 */
export type RunRelease = 'hand_back' | 'failed' | 'dropped' | 'dispatch_failed';
/** 一次派发尝试。 */
export interface LedgerAttempt {
    /** 调用 id：原生是 `tool/call.callId`，PTC 是 `subCallId`。 */
    readonly callId: string;
    /** 命名空间键。 */
    readonly ns: string;
    /** 尝试事件在日志里的序号。 */
    readonly seq: number;
    /** 尝试事件的时刻（Unix 毫秒）。 */
    readonly at: number;
    /** 派发工具名。 */
    readonly tool: string;
    /** 结局。 */
    readonly outcome: AttemptOutcome;
    /** 守卫拒绝码（仅 `guard_denied`）。 */
    readonly denialCode?: string;
}
/** 聚合计数：不受展示列表截断影响。 */
export interface AttemptTotals {
    /** 尝试总数。 */
    total: number;
    /** 成功数。 */
    succeeded: number;
    /** 未结算数。 */
    unknown: number;
    /** 一般失败数。 */
    toolError: number;
    /** 被守卫拒绝数。 */
    guardDenied: number;
}
/** 一次运行（= 一个命名空间）的账本记录。 */
export interface LedgerRun {
    /** 命名空间键。 */
    readonly ns: string;
    /** 工作项 id。 */
    readonly brief_id: string;
    /** 运行 id。 */
    readonly run_id: string;
    /** 幂等键。 */
    readonly idem: string;
    /** 授权快照版本。 */
    readonly mandate_version: number;
    /** 提示词修订号。 */
    readonly prompt_ref: string;
    /** 策略引用。 */
    readonly policy: {
        readonly id: string;
        readonly version: string;
        readonly sha256: string;
    };
    /** 原始任务的引用（不是正文）。 */
    readonly task: readonly string[];
    /** 结构化边界。 */
    readonly boundary: readonly string[];
    /** 允许的后续上下文。 */
    readonly followup: readonly string[];
    /** 正文 sha256：由**插件**按围栏之后的正文算出，模型无法提供或伪造。 */
    readonly body_sha256: string;
    /** 派发工具名。 */
    readonly tool: string;
    /** 第一次尝试的序号。 */
    readonly seq: number;
    /** 第一次尝试的时刻。 */
    readonly at: number;
    /** 运行状态。 */
    readonly state: RunState;
    /** 释放原因。 */
    readonly release?: RunRelease;
    /** 展示用的 attempt 列表。 */
    readonly attempts: readonly LedgerAttempt[];
    /** attempt 聚合计数。 */
    readonly attemptTotals: AttemptTotals;
    /** 占用这个命名空间的第一次尝试的 callId。 */
    readonly createdByCallId: string;
    /** 收到的报告。 */
    readonly report?: {
        readonly status: string;
        readonly seq: number;
        readonly at: number;
    };
    /** 血缘：本次接替的那一次运行的命名空间。 */
    readonly parent_run?: string;
    /** 历史状态。 */
    readonly releasedHistory: readonly {
        readonly state: RunState;
        readonly release?: RunRelease;
        readonly seq: number;
        readonly at: number;
    }[];
}
/** 一个工作项的状态。 */
export interface BriefState {
    /** 工作项 id。 */
    readonly brief_id: string;
    /** occupied（有未了结的运行）/ closed（有已交付的运行）/ free（可开新运行）。 */
    readonly state: 'occupied' | 'closed' | 'free';
    /** 最新一次运行的命名空间。 */
    readonly latestRun?: string;
    /** 最新一次运行的序号（内部排序用）。 */
    readonly latestSeq: number;
}
/** 一个子代理与它持有的 Mandate 的绑定。 */
export interface ChildBinding {
    /** 命名空间键。 */
    readonly ns: string;
    /** 工作项 id。 */
    readonly brief_id: string;
    /** 运行 id。 */
    readonly run_id: string;
    /** 幂等键。 */
    readonly idem: string;
    /** 授权快照版本。 */
    readonly mandate_version: number;
    /** 提示词修订号。 */
    readonly prompt_ref: string;
    /** 绑定的时刻。 */
    readonly at: number;
}
/** 账本计数器。 */
export interface DispatchLedgerCounters {
    /** 没有头部的派发尝试。 */
    unmandated: number;
    /** 头部损坏或角色不匹配。 */
    malformed: number;
    /** 同命名空间的重复尝试（在派发前被拒的运行上重试不算重复）。 */
    duplicates: number;
    /** 同工作项被另一个未了结的运行占用。 */
    briefBusy: number;
    /** 策略快照过期（由守卫记账）。 */
    policyStale: number;
    /** 找不到对应运行的报告。 */
    orphanReports: number;
    /** 持有绑定不成立（由守卫记账）。 */
    notHeld: number;
}
/** 容量快照：账本还能不能接下**一次新的派发**。 */
export interface DispatchLedgerCapacity {
    /** 已记录的运行数。 */
    readonly runs: number;
    /** 已记录的工作项数。 */
    readonly briefs: number;
    /** 运行数是否已达上限。 */
    readonly runsFull: boolean;
    /** 工作项数是否已达上限。 */
    readonly briefsFull: boolean;
    /**
     * 一次新的派发是否会被容量挡住。
     *
     * 挡住的两种情况：运行总数已满；或者工作项数已满而这次要**新建**一个工作项
     * （同一个工作项再开一次运行不占新的工作项名额）。
     */
    readonly full: boolean;
    /** 指定工作项的情况（给了工作项 id 时有）。 */
    readonly brief?: {
        /** 工作项 id。 */
        readonly brief_id: string;
        /** 该工作项下的运行数。 */
        readonly runs: number;
        /** 该工作项的状态。 */
        readonly state: BriefState['state'];
    };
}
/** 折叠出来的账本状态。 */
export interface DispatchLedgerState {
    /** 状态版本。 */
    readonly ledger: number;
    /** 运行记录，按命名空间键索引。 */
    readonly runs: Readonly<Record<string, LedgerRun>>;
    /** 工作项状态。 */
    readonly briefs: Readonly<Record<string, BriefState>>;
    /** 子代理绑定。 */
    readonly children: Readonly<Record<string, ChildBinding>>;
    /** 尚未结算的 attempt：callId → 命名空间。 */
    readonly pending: Readonly<Record<string, string>>;
    /** 计数器。 */
    readonly counters: DispatchLedgerCounters;
}
/** 折叠读到的一条会话事件。 */
export interface DispatchLedgerEventLike {
    /** 事件类型。 */
    readonly type?: unknown;
    /** 事件序号。 */
    readonly seq?: unknown;
    /** 事件时刻。 */
    readonly time?: unknown;
    /** 事件载荷。 */
    readonly data?: unknown;
}
/** 折叠选项。 */
export interface DispatchLedgerFoldOptions {
    /** 视为"派发"的工具名。 */
    readonly dispatchTools?: readonly string[];
}
/** 折叠状态的 schema（宿主状态）。 */
export declare const dispatchLedgerStateSchema: z.ZodObject<{
    ledger: z.ZodLiteral<2>;
    runs: z.ZodRecord<z.ZodString, z.ZodObject<{
        ns: z.ZodString;
        brief_id: z.ZodString;
        run_id: z.ZodString;
        idem: z.ZodString;
        mandate_version: z.ZodNumber;
        prompt_ref: z.ZodString;
        policy: z.ZodObject<{
            id: z.ZodString;
            version: z.ZodString;
            sha256: z.ZodString;
        }, z.core.$strict>;
        task: z.ZodArray<z.ZodString>;
        boundary: z.ZodArray<z.ZodString>;
        followup: z.ZodArray<z.ZodString>;
        body_sha256: z.ZodOptional<z.ZodString>;
        tool: z.ZodString;
        seq: z.ZodNumber;
        at: z.ZodNumber;
        state: z.ZodEnum<{
            completed: "completed";
            denied: "denied";
            blocked: "blocked";
            booked: "booked";
            released: "released";
        }>;
        release: z.ZodOptional<z.ZodEnum<{
            failed: "failed";
            hand_back: "hand_back";
            dropped: "dropped";
            dispatch_failed: "dispatch_failed";
        }>>;
        attempts: z.ZodArray<z.ZodObject<{
            callId: z.ZodString;
            ns: z.ZodString;
            seq: z.ZodNumber;
            at: z.ZodNumber;
            tool: z.ZodString;
            outcome: z.ZodEnum<{
                unknown: "unknown";
                succeeded: "succeeded";
                tool_error: "tool_error";
                guard_denied: "guard_denied";
            }>;
            denialCode: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        attemptTotals: z.ZodObject<{
            total: z.ZodNumber;
            succeeded: z.ZodNumber;
            unknown: z.ZodNumber;
            toolError: z.ZodNumber;
            guardDenied: z.ZodNumber;
        }, z.core.$strict>;
        createdByCallId: z.ZodString;
        report: z.ZodOptional<z.ZodObject<{
            status: z.ZodString;
            seq: z.ZodNumber;
            at: z.ZodNumber;
        }, z.core.$strict>>;
        parent_run: z.ZodOptional<z.ZodString>;
        releasedHistory: z.ZodArray<z.ZodObject<{
            state: z.ZodEnum<{
                completed: "completed";
                denied: "denied";
                blocked: "blocked";
                booked: "booked";
                released: "released";
            }>;
            release: z.ZodOptional<z.ZodEnum<{
                failed: "failed";
                hand_back: "hand_back";
                dropped: "dropped";
                dispatch_failed: "dispatch_failed";
            }>>;
            seq: z.ZodNumber;
            at: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    briefs: z.ZodRecord<z.ZodString, z.ZodObject<{
        brief_id: z.ZodString;
        state: z.ZodEnum<{
            free: "free";
            occupied: "occupied";
            closed: "closed";
        }>;
        latestRun: z.ZodOptional<z.ZodString>;
        latestSeq: z.ZodNumber;
    }, z.core.$strict>>;
    children: z.ZodRecord<z.ZodString, z.ZodObject<{
        ns: z.ZodString;
        brief_id: z.ZodString;
        run_id: z.ZodString;
        idem: z.ZodString;
        mandate_version: z.ZodNumber;
        prompt_ref: z.ZodString;
        at: z.ZodNumber;
    }, z.core.$strict>>;
    pending: z.ZodRecord<z.ZodString, z.ZodString>;
    counters: z.ZodObject<{
        unmandated: z.ZodNumber;
        malformed: z.ZodNumber;
        duplicates: z.ZodNumber;
        briefBusy: z.ZodNumber;
        policyStale: z.ZodNumber;
        orphanReports: z.ZodNumber;
        notHeld: z.ZodNumber;
    }, z.core.$strict>;
}, z.core.$strict>;
/**
 * 造一份空账本。
 * @returns 空状态。
 */
export declare function initialDispatchLedgerState(): DispatchLedgerState;
/**
 * 裁剪展示用的 attempt 列表：保留最早的一条与最近的几条。
 *
 * **聚合不看这个列表**（看 `attemptTotals`），所以裁剪不会改变状态。
 * @param attempts - 全部 attempt。
 * @returns 裁剪后的列表。
 */
export declare function trimAttempts(attempts: readonly LedgerAttempt[]): LedgerAttempt[];
/**
 * 裁剪历史状态列表。
 * @param history - 全部历史。
 * @returns 最近的几条。
 */
export declare function trimReleasedHistory(history: readonly {
    state: RunState;
    release?: RunRelease;
    seq: number;
    at: number;
}[]): {
    state: RunState;
    release?: RunRelease;
    seq: number;
    at: number;
}[];
/**
 * 算出一次尝试的结局。
 *
 * 守卫的拒绝文案统一前缀 `DISPATCH_LEDGER_V2:<CODE>`，宿主把它包成
 * `Error: <reason>`（原生走 `tool/result` 的 message.content，PTC 走
 * `tool/ptc-dispatch` 的 content）——所以内容文本是跨代次宿主都可用的判据。
 * @param isError - 结果是否失败。
 * @param content - 结果内容块。
 * @returns 结局与（可选的）拒绝码。
 */
export declare function classifyToolOutcome(isError: boolean, content: unknown): {
    outcome: AttemptOutcome;
    denialCode?: string;
};
/**
 * 从一段结果内容里读出守卫拒绝码。
 * @param content - 结果内容块。
 * @returns 拒绝码；不是守卫拒绝时 undefined。
 */
export declare function detectGuardDenialCode(content: unknown): string | undefined;
/**
 * 聚合一次运行的 attempt 计数，得出它的状态。
 *
 * 优先级：succeeded → unknown → tool_error → 全是 guard_denied。
 *
 * 两条额外的单调性规则：
 *
 * 1. **报告是终态**：报告到达之后，后来的 attempt 不再改写状态。
 * 2. **已落地的终态不被后来的 attempt 改写**：released / completed / blocked
 *    之后不再回到 booked——否则"第二次被拒的失败"会把第一次的结论改掉。
 *    `denied` **是例外**：它只说明这个运行的尝试全部被守卫在派发前拒掉，
 *    没有任何已经发生的派发值得保护，所以再收到一次尝试时按计数重算
 *    （修正后的同一命名空间因此能真的派发出去）。
 * @param run - 当前运行记录。
 * @param totals - attempt 聚合计数。
 * @returns 运行状态。
 */
export declare function aggregateRunState(run: LedgerRun, totals: AttemptTotals): RunState;
/**
 * 重建工作项状态。
 * @param runs - 运行记录。
 * @returns 工作项状态。
 */
export declare function rebuildBriefs(runs: Readonly<Record<string, LedgerRun>>): Record<string, BriefState>;
/**
 * 容量查询：账本还能不能接下**一次新的派发**。
 *
 * 纯函数，守卫在放行新派发**之前**问它：满了就用 MANDATE_LEDGER_FULL 拒绝。
 * 账本本身**不淘汰**任何历史——淘汰会让旧命名空间重新变得可派，等于绕过防重。
 *
 * @param state - 当前状态。
 * @param briefId - 本次派发要用的工作项 id；给了就一并报出它的情况。
 * @returns 容量快照。
 */
export declare function dispatchLedgerCapacity(state: DispatchLedgerState, briefId?: string): DispatchLedgerCapacity;
/**
 * 读一个工作项是否被未了结的运行占用。
 * @param state - 当前状态。
 * @param brief_id - 工作项 id。
 * @param excludeNs - 不计入的命名空间（一般是本次要开的新运行）。
 * @returns 是否被占用。
 */
export declare function briefIsBusy(state: DispatchLedgerState, brief_id: string, excludeNs?: string): boolean;
/**
 * 读一个工作项最新一次运行的命名空间。
 * @param state - 当前状态。
 * @param brief_id - 工作项 id。
 * @returns 命名空间；没有时 undefined。
 */
export declare function latestRunNsOfBrief(state: DispatchLedgerState, brief_id: string): string | undefined;
/**
 * 读一个工作项的状态。
 * @param state - 当前状态。
 * @param brief_id - 工作项 id。
 * @returns 工作项状态；没有时 undefined。
 */
export declare function briefStateOf(state: DispatchLedgerState, brief_id: string): BriefState['state'] | undefined;
/**
 * 判断一个命名空间是否已被**别的**尝试占用。
 *
 * 守卫在执行期用它判"重复"：宿主把本次调用先写进日志，所以本次调用自己
 * 也会出现在账本里——必须按 callId 排除自己。
 * @param state - 当前状态。
 * @param ns - 命名空间键。
 * @param callId - 本次调用的 id。
 * @returns 是否已被别的尝试占用。
 */
export declare function isNamespaceClaimedByAnother(state: DispatchLedgerState, ns: string, callId: string): boolean;
/**
 * 读一条运行记录。
 * @param state - 当前状态。
 * @param ns - 命名空间键。
 * @returns 运行记录；没有时 undefined。
 */
export declare function runOf(state: DispatchLedgerState, ns: string): LedgerRun | undefined;
/**
 * 把一条**已提交**的会话事件折进账本。
 *
 * 纯函数：与本事件无关时返回**同一个引用**（`Object.is` 相等，下游零工作）。
 * @param state - 当前状态。
 * @param event - 已提交的事件。
 * @param options - 折叠选项。
 * @returns 下一份状态。
 */
export declare function foldDispatchLedger(state: DispatchLedgerState, event: DispatchLedgerEventLike, options?: DispatchLedgerFoldOptions): DispatchLedgerState;
/**
 * 折叠一整份会话日志。
 * @param events - 有序事件。
 * @param options - 折叠选项。
 * @returns 折叠后的状态。
 */
export declare function foldDispatchLedgerEvents(events: readonly DispatchLedgerEventLike[], options?: DispatchLedgerFoldOptions): DispatchLedgerState;
/**
 * 把子代理与它持有的 Mandate 绑定起来。
 *
 * 关联只用**持久事实**，分两条来源：
 *
 * 1. 父会话的 §subagent/catalog§ 给出子会话 id（可续子代理）；
 * 2. 调用方给定的**候选会话列表**——one-shot 子代理没有 catalog 条目，只能
 *    这样把候选交给本函数。
 *
 * 两条来源合并后，一律按 §header.parentSession === 父会话 id§ 过滤：**不做
 * 启发式猜测**。读不到子会话日志就**不绑**——宁可让绑定缺席，也不给一个错的
 * id。
 *
 * @param state - 当前状态。
 * @param parent - 父会话。
 * @param resolve - 按 id 解析子会话的读取器。
 * @param candidates - 候选子会话（one-shot 回退）。
 * @returns 新状态；没有新绑定时是同一个引用。
 */
export declare function bindChildMandates(state: DispatchLedgerState, parent: SessionLike, resolve: (childId: string) => SessionLike | undefined, candidates?: readonly SessionLike[]): DispatchLedgerState;
//# sourceMappingURL=ledger.d.ts.map