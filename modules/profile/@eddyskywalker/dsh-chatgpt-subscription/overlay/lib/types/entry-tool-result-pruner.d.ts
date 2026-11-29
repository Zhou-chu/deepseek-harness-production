/**
 * 「工具结果修剪器」的宿主入口 —— 本包自己的 loader 行（fork 版）。
 *
 * DSH 官方的 `@deepseek-ai/dsh-compaction-tool-result-pruner` 只按**字符预算**
 * 修剪历史工具结果：超过 `thresholdChars` 的文本按码点保留头部与尾部、中间换成
 * 固定标记，再以 `surfaceOp: replace` 追加一条新的 `tool/result`，并紧挨着写一条
 * `compaction/prune` 计价事件。这套语义本身与 provider 无关，本文件逐字照搬，
 * 因此行为可以与官方实现一一对照。
 *
 * 与官方实现的两点差别，也正是 "fork" 的全部理由：
 *
 * 1. **provider 感知的跳过**。缓存前缀型 provider（`kimi-code` 与 `minimax-code`）上，改写历史工具
 *    结果会把 provider 侧的 content-prefix 缓存从被改写点一直作废到对话末尾：
 *    实测 838k token 的会话里，一次修剪省下约 418k token 的上下文，却要按全价
 *    重建约 414k token 的前缀，比摘要式压缩贵得多。所以对这类 provider 直接跳过，
 *    一次都不改历史。
 * 2. **不 import 任何 harness 的 compaction/session/token-meter 包**。本包的
 *    `peerDependencies` 里没有它们（也不该有：装不装它们不该由本包决定），
 *    所以全部按**结构契约**描述：`SessionLike` / `SessionEventLike` /
 *    `ToolResultMessageLike` 都是本文件里的局部接口，`deepFreeze` 也是本地实现。
 *    这样从 0.1.2-alpha.5 到 0.2.2-rc.3 的每一代 harness 都能解析这个模块。
 *
 * 与官方实现的一致性以测试锁定：`test/tool-result-pruner.test.ts` 覆盖配置校验、
 * 代理对不劈开、非文本块不计价、以及 `compaction/prune` 与替换事件的先后顺序。
 *
 * @module @eddyskywalker/dsh-chatgpt-subscription/tool-result-pruner
 */
import { Service } from '@deepseek-ai/cordis';
import type { Context } from '@deepseek-ai/cordis';
import type { ContentBlock } from '@deepseek-ai/dsh-llm';
import z from '@deepseek-ai/schemastery';
/** 替换被删除中间段的固定标记。与官方实现逐字一致。 */
export declare const PRUNE_MARKER = "\n\n[... tool result middle pruned ...]\n\n";
/** 编码代理工具输出的低摩擦默认值。与官方实现逐字一致。 */
export declare const DEFAULTS: ResolvedConfig;
/**
 * 默认跳过的 provider。
 *
 * `kimi-code` 与 `minimax-code` 都是缓存前缀型 provider：改写历史工具结果会让
 * provider 侧的前缀缓存从改写点失效到对话末尾，重建成本高于修剪省下的输入，
 * 所以对这两条线路默认一次都不改历史。这个名单可以通过配置 `skipProviders`
 * 整体替换（传空数组即恢复"对所有 provider 都修剪"）。
 */
export declare const DEFAULT_SKIP_PROVIDERS: readonly string[];
/** 字符预算策略；额外带一个 provider 跳过名单。 */
export interface ToolResultPruneConfig {
    /** 合并文本超过这么多 Unicode 码点时修剪。默认 8192。 */
    thresholdChars?: number;
    /** 保留的最大头部码点数。默认 4096。 */
    headChars?: number;
    /** 保留的最大尾部码点数。默认 1024。 */
    tailChars?: number;
    /**
     * 命中即整场跳过修剪的 provider id 名单。默认 `['kimi-code', 'minimax-code']`。
     *
     * 与官方实现的三个数值配置项并列接受，因此把官方配置原样搬过来不会因为
     * "未知键" 报错。
     */
    skipProviders?: readonly string[];
}
/** 校验后、已脱离原对象且深冻结的修剪配置。 */
export interface ResolvedConfig {
    /** 修剪阈值（Unicode 码点数）。 */
    readonly thresholdChars: number;
    /** 头部保留码点数。 */
    readonly headChars: number;
    /** 尾部保留码点数。 */
    readonly tailChars: number;
}
/** 一条已落地的替换：被遮蔽的原事件与它的大小账。 */
export interface PrunedEntry {
    /** 被替换事件遮蔽的完整保真工具结果事件。 */
    readonly originalSeq: number;
    /** 新追加的已修剪工具结果事件。 */
    readonly replacementSeq: number;
    /** 原事件与替换事件共享的工具调用 id（运行期是字符串）。 */
    readonly callId: string;
    /** 原文本大小（Unicode 码点数）。 */
    readonly charsBefore: number;
    /** 替换文本大小（Unicode 码点数）。 */
    readonly charsAfter: number;
}
/** 一次稳定表层修剪的汇总结果。 */
export interface PruneResult {
    /** 按表层快照顺序排列的替换。 */
    readonly pruned: readonly PrunedEntry[];
    /** 所有替换合计省下的 Unicode 码点数。 */
    readonly charsRemoved: number;
}
/**
 * 服务名契约。
 *
 * 宿主级守卫要按名字在 `ctx.reflect.store` 与 `agent.ctx.get()` 里找实例，
 * 所以这个名字必须导出一份，不能在两处各写一个字符串字面量。
 */
export declare const PRUNER_SERVICE_NAME = "toolResultPruner";
/** 与 `@deepseek-ai/dsh-llm` 的 `ToolResultMessage` 结构对齐的局部形状。 */
export interface ToolResultMessageLike {
    /** 工具结果内容块。 */
    readonly content?: readonly ContentBlock[];
    /** 消息来源；工具结果带 `callId`。 */
    readonly source?: {
        readonly callId?: unknown;
    };
    /** 其余字段原样保留（meta、isError、未来新增字段等）。 */
    readonly [key: string]: unknown;
}
/** 一条会话事件的结构形状（只用到 `type` / `data`）。 */
export interface SessionEventLike {
    /** 事件类型标签。 */
    readonly type?: string;
    /** 事件在日志里的序号。 */
    readonly seq?: number;
    /** 事件负载；`tool/result` 带 `message`。 */
    readonly data?: unknown;
}
/** 会话表层：被当前请求实际引用的节点序号。 */
export interface SessionSurfaceLike {
    /** 当前表层节点序号（有序）。 */
    readonly nodes?: readonly number[];
}
/**
 * 会话的最小结构契约。
 *
 * 刻意保留 `eventAt` / `deriveEventMessage` / `append` 的**宽松签名**：
 * 各代 harness 的 `Session` 实现签名不同（品牌化的 `SessionSeq`、不同的负载
 * 联合类型），把它们写成硬约束会让真会话反而"不满足"这个接口。
 */
export interface SessionLike {
    /** 当前表层。 */
    readonly surface?: SessionSurfaceLike;
    /** 按序号取事件。 */
    eventAt(seq: number): SessionEventLike | undefined;
    /** 把事件还原成一条消息。 */
    deriveEventMessage(event: SessionEventLike): unknown;
    /** 追加一条事件并返回它的落点。 */
    append(type: string, data: unknown, options?: unknown): {
        readonly seq: number;
    };
}
/**
 * 按 Unicode 码点计数，不劈开代理对。
 *
 * @param text - 待测量的文本。
 * @returns 码点数。
 */
export declare function codePointLength(text: string): number;
/**
 * 校验并解析字符预算。
 *
 * 校验规则与官方实现逐字对齐：未知键报错、`thresholdChars` 必须为正整数、
 * 头尾必须为非负整数、且 `headChars + marker + tailChars` 不得超过阈值。
 *
 * @param config - 原始配置。
 * @returns 已脱离原对象且深冻结的配置。
 */
export declare function resolveConfig(config?: ToolResultPruneConfig): ResolvedConfig;
/**
 * 把跳过名单解析成一个只读集合。
 *
 * @param skipProviders - 配置里的名单；省略时用 {@link DEFAULT_SKIP_PROVIDERS}。
 * @returns 只读集合（每次调用都是新的实例）。
 */
export declare function resolveSkipProviders(skipProviders?: readonly string[]): ReadonlySet<string>;
/**
 * 读会话的 provider id。
 *
 * 先读 `requestHeader().config.provider`（新代的权威来源），读不到再退回扁平
 * 的 `session.provider`（跨代兼容形状）。任何一步抛错都只是"读不到"，不影响
 * 修剪本身。
 *
 * @param session - 任意会话对象。
 * @returns provider id，读不到时为 `undefined`。
 */
export declare function readSessionProvider(session: unknown): string | undefined;
/**
 * 判断这一场会话是否应当整场跳过修剪。
 *
 * 判定只依赖会话本身，不读事件、不写日志：命中时 {@link ToolResultPruner.pruneSession}
 * 会在任何读写之前直接返回空结果。
 *
 * @param session - 任意会话对象。
 * @param skipProviders - 跳过名单；省略时用默认的 `['kimi-code', 'minimax-code']`。
 * @returns 命中名单时为 `true`。
 */
export declare function shouldSkipPruningForSession(session: unknown, skipProviders?: ReadonlySet<string>): boolean;
/**
 * 确定性的、免模型的工具结果修剪服务（provider 感知版）。
 *
 * 与官方实现的差别只在两处：`pruneSession` 先按 provider 判定是否整场跳过，
 * 且 token 计价走结构探测（`ctx.tokenMeter` 缺失时按 0 计），因此这一行在没有
 * token-meter 的宿主上也能工作。
 */
export declare class ToolResultPruner extends Service {
    /**
     * 每个被遮蔽节点都要计价，所以修剪确实需要计价能力。
     *
     * 声明成注入依赖是为了拿到 harness 提供的 meter；实现里仍按结构探测读取，
     * 这样直接 `new` 出来的实例（测试、宿主自建）不会因为缺服务而炸掉。
     */
    static inject: string[];
    /** loader 侧的配置 schema：与官方实现同样的三个数值项。 */
    static Config: z<ToolResultPruneConfig>;
    /** 解析后不可变的字符预算。 */
    readonly config: ResolvedConfig;
    /** 命中即整场跳过的 provider 集合。 */
    readonly skipProviders: ReadonlySet<string>;
    /**
     * @param ctx - 宿主上下文（服务自注册为 `toolResultPruner`）。
     * @param config - 原始配置。
     */
    constructor(ctx: Context, config?: ToolResultPruneConfig);
    /**
     * 只统计文本块的码点数；非文本块不计价。
     *
     * @param blocks - 待测量的工具结果内容。
     * @returns 所有 text 块的码点数合计。
     */
    measureContent(blocks: readonly ContentBlock[]): number;
    /**
     * 把超预算的文本中间段换成标记，同时保留富内容块的顺序。
     *
     * 切片按 Unicode 码点而不是 UTF-16 码元，因此保留边界不会劈开代理对；
     * 字素簇仍可能被切开（与官方实现一致）。
     *
     * @param blocks - 原始工具结果内容。
     * @returns 已修剪的内容；文本在预算内时为 `null`。
     */
    pruneContent(blocks: readonly ContentBlock[]): ContentBlock[] | null;
    /**
     * 从当前稳定表层快照修剪所有超预算的工具结果。
     *
     * **provider 判定在最前面**：命中跳过名单时直接返回空结果，既不读事件也不
     * 追加事件，所以缓存前缀型 provider 的会话日志一次都不会被动过。
     *
     * 每条替换原样保留除 `content` 之外的全部事件数据，引用被遮蔽的节点让回放
     * 能还原替换输入，并在它之前紧挨着写一条 `compaction/prune` 计价事件，让纯
     * 消费者不需要按节点保存状态就能减掉被遮蔽节点的启发式价格。
     *
     * @param session - 表层会被改写的会话。
     * @returns 已落地的替换与合计省下的码点数。
     */
    pruneSession(session: SessionLike): PruneResult;
    /**
     * 用宿主注入的 token meter 估计一条消息的价格。
     *
     * 按结构探测而不是按注入硬取：token-meter 在部分宿主上不存在，而修剪必须在
     * 那种宿主上照常工作；读不到就按 0 计。
     *
     * @param message - 被遮蔽的消息。
     * @returns 估计的 token 数；不可用时为 0。
     */
    private estimateMessageTokens;
}
export default ToolResultPruner;
//# sourceMappingURL=entry-tool-result-pruner.d.ts.map