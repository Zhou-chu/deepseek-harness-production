/**
 * 直接检索工具的导航意图判定。
 *
 * 只有最新一条真实用户消息明确表达定位/列举/搜索意图，且没有编辑、审查、
 * 验证或全量审计要求时才返回 true。读不到事件、文本为空或意图冲突一律 false。
 * 这层刻意保守：它宁可让检索投影不生效，也不把需要完整源码的任务压成大纲。
 *
 * @module dsh-chatgpt-subscription/host/cache-warmup/retrieval-intent
 */
/** 新独立开关覆盖的工具；其它工具仍走原有 cacheWarmup 路径。 */
export declare const CACHE_WARMUP_RETRIEVAL_TOOLS: ReadonlySet<string>;
/**
 * 最新用户消息是否明确属于导航任务，或当前会话正处于只读计划模式（`plan/mode` `active: true`）。
 * @param agent - 工具执行事件里的 agent。
 * @returns 明确导航（无源码工作信号）或处于只读计划模式时为 true。
 */
export declare function cacheWarmupNavigationIntentOf(agent: unknown): boolean;
//# sourceMappingURL=retrieval-intent.d.ts.map