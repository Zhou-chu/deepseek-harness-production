import type { GenerateOptions, OutboundContentBlock, StreamChunk, TokenUsage } from '../common/llm-compat.ts';
import type { ResolvedRequestImages } from '../common/request-images.ts';
import { type RelayOneModelEntry } from './model-catalog.ts';
import type { RelayOneSettings } from './token-store.ts';
/** Standard OpenAI Responses request; no Codex subscription-only headers or Lite items. */
export declare function buildRelayOneResponsesRequest(options: GenerateOptions, images: ResolvedRequestImages, entry: RelayOneModelEntry, settings: RelayOneSettings): Record<string, unknown>;
export declare function buildRelayOneChatRequest(options: GenerateOptions, images: ResolvedRequestImages, entry: RelayOneModelEntry, settings: RelayOneSettings): Record<string, unknown>;
interface OpenText {
    index: number;
    kind: 'text' | 'reasoning';
    text: string;
}
interface PendingTool {
    index: number;
    id: string;
    name: string;
    arguments: string;
    started: boolean;
}
export interface RelayOneChatStreamState {
    blocks: OutboundContentBlock[];
    open: OpenText | null;
    tools: Map<string, PendingTool>;
    finishReason: string | null;
    sawDone: boolean;
    sawUsage: boolean;
    usage: TokenUsage | null;
    finished: boolean;
}
export declare function createRelayOneChatStreamState(): RelayOneChatStreamState;
export declare function feedRelayOneChatPayload(state: RelayOneChatStreamState, payload: unknown): StreamChunk[];
export declare function closeRelayOneChatStream(state: RelayOneChatStreamState): StreamChunk[];
export declare function processRelayOneChatLine(line: string, state: RelayOneChatStreamState): StreamChunk[];
export declare function assertRelayOneChatStreamComplete(state: RelayOneChatStreamState): void;
export {};
//# sourceMappingURL=mapper-openai.d.ts.map