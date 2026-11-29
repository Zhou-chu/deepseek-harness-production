/** 官方 Agent Teams 的指引段名。 */
export declare const TEAM_POLICY_SECTION = "team:policy";
/** 尾部撤销通知的来源 kind（本包自有，见下方 MessageSourceMap 增补）。 */
export declare const TEAM_BOARD_NOTICE_SOURCE_KIND = "team-board-notice";
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** 本包在 agent/pre-step 末尾追加的团队任务板提示（不是新的用户回合）。 */
        'team-board-notice': {
            kind: 'team-board-notice';
        } & {
            form?: 'notice';
            summary?: string;
        };
    }
}
/** 守卫交回的句柄。 */
export interface TeamPolicyCacheGuard {
    /** 摘掉本守卫挂上的全部东西（幂等）。 */
    dispose(): void;
}
/** 守卫选项。 */
export interface TeamPolicyCacheGuardOptions {
    /** 是否启用；每次装配与每步都重读，所以设置保存后下一步就生效。默认开启。 */
    readonly enabled?: () => boolean;
}
/**
 * 从插件配置里读开关。
 * @param config - 插件配置（结构化：只读一个键）。
 * @returns 是否启用本守卫；未声明时按开启处理（宿主 schema 的默认值）。
 */
export declare function resolveTeamPolicyCacheGuardEnabled(config: {
    teamPolicyCacheGuard?: unknown;
} | undefined): boolean;
/**
 * 装一台「Agent Teams 策略段缓存守卫」。
 *
 * 幂等性留给调用方：同一个 ctx 装两次会得到两条监听器，宿主入口应当只装一次。
 * @param ctx - 宿主上下文（结构化：老代 ctx 也认）。
 * @param options - 开关读取器。
 * @returns 句柄，dispose 摘掉全部挂载。
 */
export declare function installTeamPolicyCacheGuard(ctx: unknown, options?: TeamPolicyCacheGuardOptions): TeamPolicyCacheGuard;
export default installTeamPolicyCacheGuard;
//# sourceMappingURL=team-policy-cache-guard.d.ts.map