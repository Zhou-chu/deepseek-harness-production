import { LlmAdapter, type GenerateOptions, type LlmModelInfo, type LlmProviderInfo, type LlmResolvedModelInfo, type PreparedAdapterCall, type ResolvedRetryPolicy, type StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { LlmError } from '../common/llm-compat.ts';
import { type AttachmentImageReader } from '../common/request-images.ts';
import { type PromptCacheOverride } from '../common/prompt-cache-policy.ts';
import { RelayOneCatalogManager } from './catalog-manager.ts';
import { RelayOneCredentialStore, RelayOneSettingsStore } from './token-store.ts';
import { PROVIDER_ID, PROVIDER_NAME } from './types.ts';
export interface RelayOneAdapterOptions {
    fetchFn?: typeof fetch;
    attachments?: AttachmentImageReader;
    promptCache?: PromptCacheOverride;
}
interface ClassifiedError extends LlmError {
    status?: number;
    relayOneStatus?: number;
    relayOneDetail?: string;
}
export declare function classifyRelayOneResponse(response: Response, apiKey?: string): Promise<ClassifiedError>;
export declare class RelayOneAdapter extends LlmAdapter {
    private readonly store;
    private readonly settingsStore;
    private readonly catalog;
    private readonly options;
    private readonly fetchFn;
    private readonly fallbacks;
    constructor(store?: RelayOneCredentialStore, settingsStore?: RelayOneSettingsStore, catalog?: RelayOneCatalogManager, options?: RelayOneAdapterOptions);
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
    private streamWithEntry;
    private buildRequest;
    private openRequest;
    private requestStream;
}
export { PROVIDER_ID, PROVIDER_NAME };
//# sourceMappingURL=adapter.d.ts.map