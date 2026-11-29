/**
 * Mandate v2 的**头部文法与 schema**。
 *
 * ## 头部长什么样
 *
 * 头部是**一段围栏块**，必须从文本的**第 0 个字符**开始（允许前导空白），
 * 后面紧跟 JSON 与结束围栏：
 *
 * ```
 * ```dsh-mandate-v2
 * {"v":2,"kind":"dispatch","brief_id":"b-7f","run_id":"r-1","idem":"i-1", ...}
 * ```
 *
 * 三种状态，缺一不可：
 *
 * - `none`：文本不以围栏开头 → **没有头部**（旧消息）。调用方按"降级审计"
 *   处理，不做拦截。
 * - `invalid`：围栏在，但 JSON 非法、字段越界、版本不认识、kind 与字段组合
 *   不合法 → **头部损坏**。
 * - `ok`：解析出符合 v2 schema 的头部。
 *
 * ## 为什么头部里没有 session id
 *
 * 模型**天然不知道自己的 session id**，而"owner 必须等于我的 session id"
 * 这种要求模型根本无法满足。身份全部由宿主从持久事实推导：签发方是发起
 * 派发的那次调用的会话，持有方是自身日志里含有这份 Mandate 的子会话，
 * 报告接收方是持有方的 `header.parentSession`。
 *
 * ## 为什么正文不进头部
 *
 * 头部会被抄进子会话日志与父会话的 inbox 日志，正文再抄一遍就是双份存储。
 * 正文由**插件自己算出的 sha256** 锚定（围栏之后的全部文本），账本只存哈希。
 *
 * 模型**不能**在头部里提供正文哈希：提供了就是伪造，schema 会因为未知字段
 * 直接判它损坏。哈希只由插件算，模型无从干预。
 *
 * @module dsh-chatgpt-subscription/host/dispatch-ledger/header
 */
/** 围栏协议 id：头部围栏的固定标识。 */
export declare const MANDATE_PROTOCOL_ID = "dsh-mandate-v2";
/** 头部格式版本（`v`）。 */
export declare const MANDATE_HEADER_VERSION = 2;
/** 受支持的授权快照版本（`mandate_version`）。 */
export declare const MANDATE_SUPPORTED_MANDATE_VERSION = 1;
/** 围栏内 JSON 的最大 UTF-8 字节数。 */
export declare const MANDATE_HEADER_MAX_BYTES = 4096;
/** id 字段允许的字符集。 */
export declare const MANDATE_ID_PATTERN: RegExp;
/** 头部的开场围栏。 */
export declare const MANDATE_FENCE_OPEN: string;
/** 头部的收尾围栏。 */
export declare const MANDATE_FENCE_CLOSE = "```";
/** 消息角色。 */
export type MandateKind = 'dispatch' | 'report' | 'steer';
/** 报告状态。 */
export type MandateReportStatus = 'ready' | 'hand_back' | 'blocked' | 'failed' | 'dropped';
/** 策略引用。 */
export interface MandatePolicyRef {
    /** 策略 id。 */
    readonly id: string;
    /** 策略版本。 */
    readonly version: string;
    /** 策略摘要（前缀）。 */
    readonly sha256: string;
}
/** 一次运行的引用（血缘用）。 */
export interface MandateRunRef {
    /** 工作项 id。 */
    readonly brief_id: string;
    /** 运行 id。 */
    readonly run_id: string;
    /** 幂等键。 */
    readonly idem: string;
}
/** 上下文扩权声明。 */
export interface MandateGrant {
    /** 允许的后续上下文引用。 */
    readonly context: readonly string[];
}
/** 一份解析通过的 Mandate v2 头部。 */
export interface MandateHeader {
    /** 头部格式版本。 */
    readonly v: 2;
    /** 消息角色。 */
    readonly kind: MandateKind;
    /** 工作项 id（跨运行稳定）。 */
    readonly brief_id: string;
    /** 运行 id（一次派发尝试）。 */
    readonly run_id: string;
    /** 运行内的幂等键。 */
    readonly idem: string;
    /** 授权快照版本。 */
    readonly mandate_version: number;
    /** 提示词修订号。 */
    readonly prompt_ref: string;
    /** 策略引用。 */
    readonly policy: MandatePolicyRef;
    /** 原始任务的**引用**（不是正文）。 */
    readonly task?: readonly string[];
    /** 结构化边界。 */
    readonly boundary?: readonly string[];
    /** 允许的后续上下文。 */
    readonly followup?: readonly string[];
    /** 血缘：本次运行接替的那一次运行。 */
    readonly parent_mandate?: MandateRunRef | null;
    /** 上下文扩权声明（只有 steer 带）。 */
    readonly grant?: MandateGrant | null;
    /** 报告状态（只有 report 带）。 */
    readonly status?: MandateReportStatus;
}
/** 解析状态。 */
export type MandateParseState = 'none' | 'invalid' | 'ok';
/** 一次头部解析的结果。 */
export interface MandateParseResult {
    /** 解析状态。 */
    readonly state: MandateParseState;
    /** 解析通过时的头部。 */
    readonly header?: MandateHeader;
    /** 失败原因（`invalid` 时有）。 */
    readonly reason?: string;
    /** 围栏之后的正文（`ok` 时有）。 */
    readonly body?: string;
}
/**
 * 每种角色**允许携带**的字段集。
 *
 * 同一个字段集只写一次：它既出现在 kind 违规的拒绝文案尾部（模型被拒时当场
 * 唯一的纠错入口），也出现在守卫的两条 `MANDATE_KIND` 拒绝里。文案与 schema
 * 各写一套，迟早会重演"样板自己非法"那类事故。
 */
export declare const MANDATE_KIND_FIELDS: Readonly<Record<MandateKind, string>>;
/**
 * 解析一段文本里的 Mandate v2 头部。
 *
 * 这是**纯函数**：同样的文本永远得到同样的结果，不抛错。
 * @param text - 候选文本（一段提示词或一条消息）。
 * @returns 解析结果。
 */
export declare function parseMandateHeader(text: unknown): MandateParseResult;
/**
 * 取出围栏之后的正文。
 *
 * 正文是"任务描述"本身：它不进账本，只被插件算出的 sha256 锚定。
 * @param text - 含头部的文本。
 * @returns 正文；没有头部时 undefined。
 */
export declare function mandateBodyOf(text: unknown): string | undefined;
/**
 * 算出一个头部的命名空间键。
 *
 * 命名空间 = (brief_id, run_id, idem)。它由第一次派发尝试占用，此后**永不
 * 可复用**；`released` 只解禁 brief，不解禁命名空间。
 * @param header - 头部。
 * @returns 命名空间键。
 */
export declare function mandateNamespaceKey(header: MandateHeader): string;
/**
 * 算出一个命名空间键。
 * @param brief_id - 工作项 id。
 * @param run_id - 运行 id。
 * @param idem - 幂等键。
 * @returns 命名空间键。
 */
export declare function mandateNamespaceKeyOf(brief_id: string, run_id: string, idem: string): string;
/**
 * 算出一个头部所属的工作项键。
 * @param header - 头部。
 * @returns 工作项 id。
 */
export declare function mandateBriefKey(header: MandateHeader): string;
/**
 * 取出一个头部的运行引用（血缘用）。
 * @param header - 头部。
 * @returns 运行引用。
 */
export declare function mandateRunRefOf(header: MandateHeader): MandateRunRef;
//# sourceMappingURL=header.d.ts.map