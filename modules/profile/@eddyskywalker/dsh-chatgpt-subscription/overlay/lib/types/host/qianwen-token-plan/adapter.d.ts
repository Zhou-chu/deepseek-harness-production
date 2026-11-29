import { LlmAdapter, type GenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { type PromptCacheOverride } from '../common/prompt-cache-policy.ts';
import { type AttachmentImageReader } from '../common/request-images.ts';
import { QianwenCredentialStore, QianwenSettingsStore } from './token-store.ts';
import { PROVIDER_ID, PROVIDER_NAME } from './types.ts';
export interface QianwenAdapterOptions {
    fetchFn?: typeof fetch;
    attachments?: AttachmentImageReader;
    promptCache?: PromptCacheOverride;
}
export declare class QianwenTokenPlanAdapter extends LlmAdapter {
    private readonly store;
    private readonly settingsStore;
    private readonly options;
    constructor(store?: QianwenCredentialStore, settingsStore?: QianwenSettingsStore, options?: QianwenAdapterOptions);
    providerInfo(provider: string): LlmProviderInfo;
    providerRetryPolicy(): ResolvedRetryPolicy;
    imageRequestPricing(): undefined;
    imageRequestTarget(_provider: string, _model: string, image: ImageAttachmentRef): {
        width: number;
        height: number;
        maxBytes: number;
    };
    listModels(provider?: string): Promise<readonly LlmModelInfo[]>;
    resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
    prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall>;
    stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
    private requestStream;
}
export declare function readQianwenCacheHint(sessionId: string | undefined, settings: {
    cacheEnabled: boolean;
    cacheTtl: '5m' | '1h';
}): {
    idleMs: number;
    totalTokens: number;
} | null;
export { PROVIDER_ID, PROVIDER_NAME };
//# sourceMappingURL=adapter.d.ts.map