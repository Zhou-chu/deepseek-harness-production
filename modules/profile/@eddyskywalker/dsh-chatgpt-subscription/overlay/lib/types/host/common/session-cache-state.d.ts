export interface SessionCacheRecordShape {
    readonly updatedAt: number;
}
export interface CommonSessionCacheStateOptions<T extends SessionCacheRecordShape> {
    readonly filePath: string;
    readonly maxEntries?: number;
    readonly allowWrite?: boolean;
    readonly normalizeRecord: (value: unknown) => T | undefined;
}
export declare class CommonSessionCacheStateStore<T extends SessionCacheRecordShape> {
    private document;
    private pending;
    private readonly filePath;
    private readonly maxEntries;
    private readonly allowWrite;
    private readonly normalizeRecord;
    private static writeSequence;
    constructor(options: CommonSessionCacheStateOptions<T>);
    read(sessionId?: string): T | undefined;
    write(sessionId: string, record: T): void;
    /** Update an existing record; absence is not created implicitly. */
    update(sessionId: string, update: (record: T) => T): boolean;
    flush(): void;
    private load;
    private schedule;
    private cancelPending;
    private persist;
}
//# sourceMappingURL=session-cache-state.d.ts.map