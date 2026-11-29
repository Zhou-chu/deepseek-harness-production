/** Shared cache and caller-aware singleflight for provider-hosted media uploads. */
export type MaybePromise<T> = T | Promise<T>;
export interface HostedMediaCache<T> {
    get(key: string): MaybePromise<T | undefined>;
    set(key: string, value: T): MaybePromise<void>;
    delete(key: string): MaybePromise<boolean>;
    clear(): MaybePromise<void>;
    readonly size?: number;
}
/** Default bounded LRU; providers with durable caches can supply their own adapter. */
export declare class MemoryHostedMediaCache<T> implements HostedMediaCache<T> {
    private readonly maxEntries;
    private readonly entries;
    constructor(maxEntries?: number);
    get size(): number;
    get(key: string): T | undefined;
    set(key: string, value: T): void;
    delete(key: string): boolean;
    clear(): void;
}
export interface HostedMediaUploadCoordinatorOptions<T> {
    readonly cache?: HostedMediaCache<T>;
    readonly maxCacheEntries?: number;
}
export declare class HostedMediaUploadCoordinator<T> {
    private readonly cache;
    private readonly flights;
    constructor(options?: HostedMediaUploadCoordinatorOptions<T>);
    get size(): number;
    /** Upload once per key; one caller aborts only its own wait. */
    upload(key: string, callerSignal: AbortSignal | undefined, start: (controller: AbortController) => Promise<T>): Promise<T>;
    forget(key: string): MaybePromise<boolean>;
    clear(): MaybePromise<void>;
    private join;
}
//# sourceMappingURL=hosted-media.d.ts.map