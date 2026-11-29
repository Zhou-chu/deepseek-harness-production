export declare class StickyImageBudgetStore {
    private readonly store;
    constructor(provider: string, filePath?: string);
    /** Identities already omitted in this session, including before a restart. */
    priorDroppedKeys(sessionId?: string): ReadonlySet<string>;
    /** Persist the complete set, not just the newest omissions. */
    record(sessionId: string | undefined, keys: ReadonlySet<string>): void;
    flush(): void;
}
//# sourceMappingURL=sticky-image-budget.d.ts.map