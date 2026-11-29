/**
 * The Cline Pass LLM adapter: an OpenAI-compatible `chat/completions` stream
 * with per-account rotation and pre-first-token failover.
 *
 * Transport and mapping live in `client.ts` / `mapper.ts`; account selection
 * lives in `engine.ts`. Cline always chooses the upstream automatically.
 *
 * @module dsh-chatgpt-subscription/cline-pass-adapter
 */
import { LlmAdapter, type GenerateOptions as HarnessGenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk, type TokenUsage } from '@deepseek-ai/dsh-llm';
import type { ClinePassEngine } from './engine.ts';
import type { ClinePassStore } from './store.ts';
import { type ClinePassModelSettingsStore } from './token-store.ts';
import type { ClinePassAccountPool } from './account-pool.ts';
import { type AttachmentImageReader } from '../common/request-images.ts';
export interface ClinePassAdapterOptions {
    /** Durable attachment service, for request images. */
    attachments?: AttachmentImageReader;
    /** Response-header deadline override, used by focused transport tests. */
    headerTimeoutMs?: number;
}
export declare class ClinePassAdapter extends LlmAdapter {
    private readonly engine;
    private readonly store;
    private readonly modelSettings;
    private readonly accountPool;
    private readonly options;
    private readonly gate;
    constructor(engine: ClinePassEngine, store: ClinePassStore, modelSettings: ClinePassModelSettingsStore, accountPool: ClinePassAccountPool, options?: ClinePassAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    private settings;
    /**
     * The ids the route advertises: the shipped table, models a live scan adopted,
     * and (when asked) the gateway's own catalog — narrowed by the user's selection
     * and hidden list.
     */
    private availableModelIds;
    /** One model's resolved descriptor, from the shipped catalog plus live data. */
    private modelInfo;
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, modelId: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: HarnessGenerateOptions): AsyncIterable<StreamChunk>;
    private requestStream;
    /** Park an account that refused a request, for the reason it refused. */
    private standDown;
}
/**
 * The usage of two attempts of the same round, added up.
 *
 * A replayed turn still spent tokens, and the caller is billed for what the
 * request really cost. The first attempt is returned unchanged, so a round that
 * never replayed reports exactly the usage it always reported.
 */
export declare function mergeTokenUsage(current: TokenUsage | undefined, next: TokenUsage): TokenUsage;
//# sourceMappingURL=adapter.d.ts.map