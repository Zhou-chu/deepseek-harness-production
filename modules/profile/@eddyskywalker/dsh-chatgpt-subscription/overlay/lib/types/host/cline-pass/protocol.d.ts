/** Which pipeline the gateway routed one response through. */
export type ClinePipeline = 'direct' | 'planner';
/** What one response says about how the gateway routed it. */
export interface RoutingFacts {
    content: string | null;
    toolCalls: unknown[];
    usage: unknown;
    pipeline: ClinePipeline | null;
    canonicalSlug: string | null;
    finalProvider: string | null;
    finalProviderName: string | null;
    fallbacks: string[];
    plan: string;
    /**
     * First-party DeepSeek fingerprint, when the answer carries one.
     *
     * `provider_metadata.deepseek.systemFingerprint` is the only field that
     * proves the answer came from first-party DeepSeek; the top-level
     * `system_fingerprint` is minted by the gateway per request and says
     * nothing about the upstream.
     */
    fingerprint: string | null;
    /** Whether the serving channel is the gateway's anonymous contributor route. */
    anonymous: boolean;
}
/**
 * The gateway wraps some answers in a `{ data: … }` envelope; unwrap it.
 * @param json - raw decoded response body.
 * @returns the OpenAI-shaped payload.
 */
export declare function unwrapEnvelope(json: unknown): Record<string, unknown>;
/** Turn any error-shaped value into display text. */
export declare function errorText(value: unknown): string;
/** Account authentication refusals, including responses with no useful body. */
export declare function isAuthenticationError(message: unknown, status?: number): boolean;
/**
 * Read the routing facts out of one completed gateway response.
 * @param json - raw decoded response body (enveloped or not).
 * @returns pipeline, canonical slug, chosen upstream and fallback list.
 */
export declare function parseRouting(json: unknown): RoutingFacts;
/** Whether a value is a non-null object. */
export declare function isRecord(value: unknown): value is Record<string, unknown>;
//# sourceMappingURL=protocol.d.ts.map