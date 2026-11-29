export interface PromptCacheActivity {
    readonly lastActiveAt: number;
    readonly totalTokens: number;
}
export declare class PromptCacheActivityStore {
    private readonly store;
    constructor(provider: string, filePath?: string);
    read(sessionId?: string): PromptCacheActivity | undefined;
    record(sessionId: string | undefined, totalTokens: number, at?: number): void;
    flush(): void;
}
/** One live store per provider; tests can still construct isolated instances by path. */
export declare function promptCacheActivityStore(provider: string): PromptCacheActivityStore;
//# sourceMappingURL=cache-activity.d.ts.map