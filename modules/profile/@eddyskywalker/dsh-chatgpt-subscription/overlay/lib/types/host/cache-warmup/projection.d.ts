/**
 * 保守结构化投影：只有**可证明**的结构才换成预览，其余一律原样。
 *
 * 默认保守的四条线：
 *
 * - 小结果原样（不超过预算就不动），因为换来换去只会扰乱缓存前缀。
 * - 无法可靠解析的大文本原样；未知大文本原样；关键源码、接口/类型定义、子代理报告原样。
 * - 失败结果只允许换成「完整失败集」型预览（测试失败清单、shell 错误行），
 *   永远不会被压成一句计数 —— 计数看起来像结论，实际会把下一步的调试带偏。
 * - 预览必须自述完整度：带 ref、带省略字符数，读全文的路径写在预览里。
 *
 * 另一个不变量：本模块**不修改历史**。它返回一份新内容，调用方决定要不要写进新结果；
 * 已经进入历史的 preview 与其 refId 是常量，存储过期也不会回头改它。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/projection
 */
import { type PreviewBudget, type ProjectionResult, type ProjectToolResultInput } from './contracts.ts';
/**
 * PTC 家族的**程序传输**工具名（一个集合，两个名字）。
 *
 * 「模型写一段程序、工具调用发生在程序内部」是同一种传输，只是不同预设给主工具起
 * 了不同名字：PTC 预设叫 `run_code`，Code Mode 预设叫 `code_run`。凡是按工具名判断
 * 「这条结果来自程序传输」的地方都必须认这**整个集合**——名字只写一个，预设一换，
 * 大结果的 `ref://` 预览与精确补读就会静默失效。
 */
export declare const CACHE_WARMUP_PTC_TRANSPORT_TOOLS: ReadonlySet<string>;
/**
 * 这个名字是否属于 PTC 家族的程序传输工具。
 *
 * 只做**精确**匹配：`code_runner` 之类的近似名不算，宁可少投影也不能误伤。
 * @param name - 工具名。
 * @returns 属于 {@link CACHE_WARMUP_PTC_TRANSPORT_TOOLS} 时为 true。
 */
export declare function isPtcTransportName(name: string): boolean;
/**
 * 投影一条工具结果。
 *
 * 纯函数式语义：不改入参、不写日志、不碰历史；返回新内容 + 度量。
 * 只有 `changed: true` 时才有 `refId`/`preview`。
 * @param input - 工具结果与预算。
 * @returns 投影结果。
 */
export declare function projectToolResult(input: ProjectToolResultInput): Promise<ProjectionResult>;
/** 便于测试/统计：当前生效的默认预览预算（不传会话）。 */
export declare function defaultPreviewBudget(): PreviewBudget;
//# sourceMappingURL=projection.d.ts.map