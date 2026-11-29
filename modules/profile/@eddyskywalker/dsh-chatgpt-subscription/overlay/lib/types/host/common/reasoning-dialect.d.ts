/** Learn the reasoning field a concrete OpenAI-compatible endpoint speaks. */
export declare const KNOWN_REASONING_KEYS: readonly ["reasoning_content", "reasoning_details", "reasoning"];
export declare class ReasoningKeyDialect {
    private readonly defaultKey;
    private readonly keys;
    private detected;
    constructor(defaultKey?: string, keys?: readonly string[]);
    /** Record an observed field and return its text. Empty strings still teach the key. */
    observe(source: unknown): string | undefined;
    /** Record a previously parsed fragment without re-reading the wire object. */
    observeKey(key: string): void;
    protected learn(key: string): void;
    outboundKey(): string;
    reset(): void;
}
/** Provider+endpoint isolation; one gateway's dialect never contaminates another. */
export declare class ReasoningDialectRegistry {
    private readonly maxEntries;
    private readonly dialects;
    constructor(maxEntries?: number);
    for(provider: string, endpoint: string, defaultKey?: string): ReasoningKeyDialect;
    reset(): void;
}
//# sourceMappingURL=reasoning-dialect.d.ts.map