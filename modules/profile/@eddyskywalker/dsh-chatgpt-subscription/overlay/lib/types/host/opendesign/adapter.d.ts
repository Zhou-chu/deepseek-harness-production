/**
 * The OpenDesign LLM adapter: an OpenAI-compatible `chat/completions` stream
 * with per-account rotation and pre-first-token account failover.
 *
 * Transport and mapping live in `client.ts` / `mapper.ts`. This module owns the
 * request loop: which account, and when an attempt is abandoned. There is no
 * channel layer: the gateway chooses the upstream, and a request proves nothing
 * beyond the account that served it.
 *
 * @module dsh-chatgpt-subscription/opendesign-adapter
 */
import { LlmAdapter, type GenerateOptions as HarnessGenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { OpenDesignModelSettingsStore } from './token-store.ts';
import type { OpenDesignAccountPool } from './account-pool.ts';
import { type AttachmentImageReader } from '../common/request-images.ts';
/**
 * Fallback effort ladder for a model no source describes.
 *
 * Per-model ladders come from the shipped table (transcribed from this
 * repository's sibling registries) and from the live catalog; this trio is only
 * what a model with no data at all is offered. The wire carries the id string,
 * so an over-offered level is ignored rather than refused by most gateways —
 * but the ladder still prefers published data for anything the tables know.
 */
export declare const REASONING_EFFORT_IDS: readonly string[];
/**
 * How this route carries a mid-conversation tool change, or undefined for none.
 *
 * `in-history`, not `addition-only`: both append an addition, but only
 * `in-history` can also express a REMOVAL. Under `addition-only` a revoked
 * tool is deleted from the declaration list, the top-level `tools` array
 * shrinks, and the gateway's prefix match is thrown away for the whole prompt.
 *
 * The field is spread into the descriptor only when this route wants one, so a
 * harness generation that does not know it simply never reads it — no version
 * check, and no change to the message shape either way: mapper.ts renders each
 * change as a system sentence and never introduces a native dynamic-tool
 * declaration, which an OpenAI-compatible gateway has no field for.
 */
export declare function toolUpdateMode(): 'in-history' | undefined;
export interface OpenDesignAdapterOptions {
    /** Proxy-aware fetch for live chat streams. */
    fetchFn: typeof fetch;
    /** Durable attachment service, for request images. */
    attachments?: AttachmentImageReader;
    /** The account pool this adapter rotates over. */
    accountPool: OpenDesignAccountPool;
    /**
     * How long one attempt may wait for response HEADERS, before the path is
     * declared dead (`ATTEMPT_TIMEOUT_MS` by default).
     *
     * This is a header deadline, not a request deadline: it is cleared the moment
     * the response arrives, because what bounds an answer's length afterwards is
     * the stream idle watchdog (activity-based, resettable) and not a clock. The
     * option exists so a test can prove that distinction with a 30ms budget
     * instead of waiting three minutes.
     */
    headerTimeoutMs?: number;
}
export declare class OpenDesignAdapter extends LlmAdapter {
    private readonly modelSettings;
    private readonly options;
    private readonly gate;
    constructor(modelSettings: OpenDesignModelSettingsStore, options: OpenDesignAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    private get accountPool();
    private settings;
    /** One model's resolved descriptor, from the shipped table plus live data. */
    private modelInfo;
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, modelId: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: HarnessGenerateOptions): AsyncIterable<StreamChunk>;
    /** The message the pool's empty state should raise, in this line's words. */
    private noAccountError;
    private requestStream;
    /** Park an account that refused a request, for the reason it refused. */
    private standDown;
}
//# sourceMappingURL=adapter.d.ts.map