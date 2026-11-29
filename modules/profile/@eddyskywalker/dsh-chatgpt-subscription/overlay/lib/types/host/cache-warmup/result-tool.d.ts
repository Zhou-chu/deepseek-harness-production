/**
 * 模型可见的 `cache_warmup_result` 工具：对一条被投影过的结果做**精确补读**。
 *
 * 投影把超大结果换成预览，预览里带一个 `ref://<session>/<sha256>` 引用。这个
 * 工具就是那条引用的唯一读法，两个动作：
 *
 * - `page`：读一段。参数与共享的 `ResultReferenceStore.page` 逐字对齐
 *   （`sessionId` / `refId` / `offset` / `limit` / `maxBytes` / `fields` /
 *   `equals`），回来的永远是一页带 `complete` / `nextOffset` / `omitted` 的结构
 *   —— 模型必须能从返回值本身看出「读完了没有」，而不是猜。
 * - `release`：丢掉服务端的那份存储。释放之后历史里的 preview 与 refId **不变**
 *   （它们是历史的一部分），变的只是"补读不到了"。
 *
 * 三条不变量写在这个文件里：
 *
 * 1. **越权拒绝**：执行时再校验一次当前 provider 与 session。会话变了（换了线路、
 *    子会话拿到了父会话的引用）就返回结构化错误，**不去问存储**——一条被拒绝的
 *    调用不该在别人的引用上留下任何痕迹。
 * 2. **错误是值，不是异常**：开关关闭、存储缺席、引用不存在，全都返回 `ok:false`
 *    的规范值。一次「补读不到」不该变成一次失败的工具调用。存储自己抛的错误码
 *    （`SESSION_MISMATCH` / `REFERENCE_INVALID` / …）原样透传，别压成一个笼统的
 *    "读失败"，模型按码能自己纠正参数。
 * 3. **不手写模型消息**：输出走 `defineTool` 的 `output.schema` + `render`，
 *    由宿主决定怎么落到对话里。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/result-tool
 */
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ResultReferenceStore } from './index.ts';
import type { CacheWarmupRoute } from './install.ts';
import type { CacheWarmupLogEvent } from './logging.ts';
/** 注册的工具名。冻结契约的一部分，不要改动。 */
export declare const CACHE_WARMUP_RESULT_TOOL = "cache_warmup_result";
/** 工具认识的两个动作。 */
export type CacheWarmupResultAction = 'page' | 'release';
/** 工具返回的规范值。 */
export interface CacheWarmupResultValue {
    /** 这次调用是否成功。失败的细节在 `error` 里。 */
    ok: boolean;
    /** 回显动作，便于模型确认自己调的是哪一个。 */
    action: CacheWarmupResultAction;
    /** 被读/被释放的引用。 */
    refId: string;
    /** 引用所属会话（执行时校验过）。 */
    sessionId: string;
    /** page：这一次是否已经读到结尾。 */
    complete?: boolean;
    /** page：本页实际的起始位置（与请求同一单位）。 */
    offset?: number;
    /** page：下一次应继续的位置；`complete` 为真时不出现。 */
    nextOffset?: number;
    /** page：本页之外还剩多少字符没给出。 */
    omitted?: number;
    /** page：本页正文的字符数。 */
    chars?: number;
    /** page：原文总字符数（模型据此知道还剩多少要看）。 */
    totalChars?: number;
    /** page：传入 `query` 时是否命中匹配。 */
    matched?: boolean;
    /** page：`query` 命中时，首个匹配子串的精确 UTF-8 字节偏移。 */
    matchOffset?: number;
    /** release：是否真的释放掉了。 */
    released?: boolean;
    /** page：本页正文。 */
    text?: string;
    /** 失败时的结构化错误。 */
    error?: {
        /** 稳定的错误码，调用方按它分支。 */
        code: string;
        /** 给模型看的一句话说明（不含原文）。 */
        message: string;
    };
}
/** 工具依赖。 */
export interface CacheWarmupResultToolDeps {
    /** 兼容旧调用方的单线路白名单。 */
    readonly provider: string;
    /** 多线路安装时按当前路由判定；与“是否产生新预览”的设置无关。 */
    readonly allowProvider?: (provider: string) => boolean;
    /** 读一次执行所属的线路；每次执行重读，不缓存。 */
    readonly routeOf: (exec: unknown) => CacheWarmupRoute;
    /** 结果引用存储；缺席时工具照常存在，只是每次都返回结构化错误。 */
    readonly store: () => ResultReferenceStore | undefined;
    /** 指标日志出口（由安装方接上 logger；测试里可以换成断言用的收集器）。 */
    readonly log?: (event: CacheWarmupLogEvent) => unknown;
}
/**
 * 造 `cache_warmup_result` 工具。
 * @param deps - 依赖：线路校验、存储读取、指标日志。
 * @returns 可注册的工具定义。
 */
export declare function createCacheWarmupResultTool(deps: CacheWarmupResultToolDeps): ToolDefinition;
//# sourceMappingURL=result-tool.d.ts.map