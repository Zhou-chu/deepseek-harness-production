/** Timeline 的规划指引段名。 */
export declare const TIMELINE_SECTION = "timeline:planning";
/** Timeline 的任务更新工具名；它的描述随 `taskPrompt` 变。 */
export declare const TIMELINE_TASK_TOOL = "timeline_tasks";
/**
 * 默认受保护的 provider 名单。
 *
 * `kimi-code` 与 `minimax-code` 都按前缀缓存计费，而且都没有声明
 * `systemPromptUpdate: 'in-history'`：系统段一改就是整段重建。
 */
export declare const DEFAULT_TIMELINE_CACHE_PROVIDERS: readonly string[];
/** 尾部通知的来源 kind（本包自有）。 */
export declare const TIMELINE_NOTICE_SOURCE_KIND = "timeline-cache-notice";
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** 本包在 agent/pre-step 末尾追加的 Timeline 规划指引更新（不是新的用户回合）。 */
        'timeline-cache-notice': {
            kind: 'timeline-cache-notice';
        } & {
            form?: 'notice';
            summary?: string;
        };
    }
}
/** 守卫交回的句柄。 */
export interface TimelineCacheGuard {
    /** 摘掉本守卫挂上的全部东西（幂等）。 */
    dispose(): void;
}
/** 守卫选项。 */
export interface TimelineCacheGuardOptions {
    /** 是否启用；每次装配与每步都重读，所以设置保存后下一步就生效。默认开启。 */
    readonly enabled?: () => boolean;
    /** 命中即冻结的 provider 名单；省略时用 {@link DEFAULT_TIMELINE_CACHE_PROVIDERS}。 */
    readonly providers?: readonly string[];
}
/**
 * 从插件配置里读开关。
 * @param config - 插件配置（结构化：只读一个键）。
 * @returns 是否启用本守卫；未声明时按开启处理（宿主 schema 的默认值）。
 */
export declare function resolveTimelineCacheGuardEnabled(config: {
    timelineCacheGuard?: unknown;
} | undefined): boolean;
/**
 * 新正文的尾部投递正文。
 *
 * 完整重放一遍段文本，而不是只投一条「语言变了」：模型需要的是新的写作要求本身，
 * 而它已经在**旧**要求下工作了很久，只说一句「变了」等于让它自己猜变了什么。
 * @param text - 冻结之后出现的新段文本。
 * @returns 通知正文。
 */
export declare function timelineGuidanceUpdateText(text: string): string;
/**
 * 装一台「Timeline 规划段前缀缓存守卫」。
 *
 * 幂等性留给调用方：同一个 ctx 装两次会得到两条监听器，宿主入口应当只装一次。
 * @param ctx - 宿主上下文（结构化：老代 ctx 也认）。
 * @param options - 开关与线路名单。
 * @returns 句柄，dispose 摘掉全部挂载。
 */
export declare function installTimelineCacheGuard(ctx: unknown, options?: TimelineCacheGuardOptions): TimelineCacheGuard;
export default installTimelineCacheGuard;
//# sourceMappingURL=timeline-cache-guard.d.ts.map