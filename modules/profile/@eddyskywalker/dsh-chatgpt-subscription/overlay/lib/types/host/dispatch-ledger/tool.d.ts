/**
 * `dispatch_ledger`：**只读**的账本查询工具。
 *
 * ## 静态性
 *
 * 工具描述与参数表都是**编译期常量**：不随会话变化、不随开关变化、不懒注册。
 * 工具在宿主装配时**一次性注册**，此后清单不再变动——会话中途少一个或多一个
 * 工具会破坏模型的工具记忆，也会让 Kimi 的前缀缓存漂移。
 *
 * ## 两种动作
 *
 * - `action:"self"`：这个会话自己的委派上下文——会话 id、父会话 id、当前策略
 *   描述符、自身持有的 Mandate、账本开放状态，以及**协议正文**。协议正文放在
 *   返回值与渲染文本的**尾部**：模型读到的最后一块就是协议，不必把它塞进
 *   persona（persona 的预算只有 18500 字符，已经用掉 17401）。
 * - `action:"ledger"`：账本条目，支持 session / tree 两种范围与若干过滤。
 *
 * ## 只读
 *
 * 工具**不追加任何会话事件**，也不改账本：折叠是纯函数，账本是日志的投影。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/tool
 */
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import { type DispatchLedgerCache, type DispatchLedgerSessionLike, type DispatchLedgerSessions } from './guard.ts';
import type { DispatchPolicyDescriptor } from './policy.ts';
/** 注册的工具名。冻结契约的一部分，不要改动。 */
export declare const DISPATCH_LEDGER_TOOL = "dispatch_ledger";
/** 工具描述：编译期常量，≤240 字符，不含任何会话相关的内容。 */
export declare const DISPATCH_LEDGER_DESCRIPTION: string;
/** 一次查询最多返回多少行。 */
export declare const DISPATCH_LEDGER_MAX_LIMIT = 200;
/** 默认返回多少行。 */
export declare const DISPATCH_LEDGER_DEFAULT_LIMIT = 50;
/** one-shot 候选会话的读取上限（防止 sessions.list 太大）。 */
export declare const DISPATCH_LEDGER_MAX_CANDIDATES = 512;
/** 工具依赖。 */
export interface DispatchLedgerToolDeps {
    /** 共享的折叠缓存。 */
    readonly cache: DispatchLedgerCache;
    /** 会话注册表（tree 范围与 one-shot 候选的来源）。 */
    readonly sessions?: () => DispatchLedgerSessions | undefined;
    /** 当前会话的策略描述符。 */
    readonly policyFor?: (session: DispatchLedgerSessionLike) => DispatchPolicyDescriptor | undefined;
    /**
     * 当前环境的提示词修订号（由宿主注入）。
     *
     * 模型**不能自拟**：它必须从本工具的 self 结果里原样抄进头部。未注入时
     * （standalone 测试宿主）本字段缺省，模型便无从抄起。
     */
    readonly promptRef?: string;
}
/** 工具参数（静态）。 */
export interface DispatchLedgerToolArgs {
    /** 动作。 */
    readonly action?: string;
    /** 范围。 */
    readonly scope?: string;
    /** 工作项过滤。 */
    readonly brief_id?: string;
    /** 运行过滤。 */
    readonly run_id?: string;
    /** 幂等键过滤。 */
    readonly idem?: string;
    /** 状态过滤。 */
    readonly state?: string;
    /** 行数上限。 */
    readonly limit?: number;
}
/** 一份"自身 Mandate"的值形状。 */
export type DispatchLedgerMandateValue = {
    /** 工作项 id。 */
    brief_id: string;
    /** 运行 id。 */
    run_id: string;
    /** 幂等键。 */
    idem: string;
    /** 授权快照版本。 */
    mandate_version: number;
    /** 提示词修订号。 */
    prompt_ref: string;
    /** 策略引用。 */
    policy: {
        id: string;
        version: string;
        sha256: string;
    };
    /** 原始任务的引用。 */
    task: string[];
    /** 结构化边界。 */
    boundary: string[];
    /** 允许的后续上下文。 */
    followup: string[];
    /** 血缘：接替的那一次运行。 */
    parent_mandate?: {
        brief_id: string;
        run_id: string;
        idem: string;
    };
};
/**
 * 一行账本条目。
 *
 * 可空字段一律写成 **null**（不是缺省）：返回值是 JSON 值，缺省字段在
 * 校验时是"可有可无"，null 是"确定没有"，对模型更省事。
 */
export type DispatchLedgerRow = {
    /** 工作项 id。 */
    brief_id: string;
    /** 运行 id。 */
    run_id: string;
    /** 幂等键。 */
    idem: string;
    /** 命名空间键。 */
    ns: string;
    /** 运行状态。 */
    state: string;
    /** 释放原因。 */
    release: string | null;
    /** 派发工具名。 */
    tool: string;
    /** 第一次尝试的序号。 */
    seq: number;
    /** 第一次尝试的时刻。 */
    at: number;
    /** 是否已结算（没有未结算的尝试）。 */
    settled: boolean;
    /** 尝试总数。 */
    attempts: number;
    /** 提示词修订号。 */
    prompt_ref: string;
    /** 授权快照版本。 */
    mandate_version: number;
    /** 持有它的子会话 id。 */
    childId: string | null;
    /** 收到的报告。 */
    report: {
        status: string;
        seq: number;
        at: number;
    } | null;
    /** 血缘：接替的那一次运行。 */
    parent_run: string | null;
};
/**
 * 把一段头部值包成"可复制"的围栏块，并**先用真解析器自检**。
 *
 * 宁可少给一段骨架，也不给一个模型抄了就被拒的头部——这段文本是它唯一的依据。
 * @param lead - 引导语：说清哪些字段要改、哪些一个都不能动。
 * @param header - 头部值。
 * @returns 引导语 + 围栏块；判不出 `ok` 时 undefined。
 */
/**
 * 把一段头部值渲染成**多行缩进**的 JSON。
 *
 * 头部是模型与人都要读的东西：单行压缩后放进窄栏里就是一整块糊掉的文本，
 * 谁也扫不出 brief / run / policy 在哪。解析器只做 `JSON.parse`，多行与单行
 * 等价，所以这里换成键各占一行（数组仍内联，免得一个两项数组占掉三行）。
 * @param header - 头部值。
 * @returns 多行 JSON 文本。
 */
export declare function prettyHeaderJson(header: Record<string, unknown>): string;
/**
 * 构造 `dispatch_ledger` 工具。
 * @param deps - 依赖。
 * @returns 可注册的工具定义。
 */
export declare function createDispatchLedgerTool(deps: DispatchLedgerToolDeps): ToolDefinition;
//# sourceMappingURL=tool.d.ts.map