import type { GenerateOptions, OutboundContentBlock, StreamChunk } from '../common/llm-compat.ts';
import type { ResolvedRequestImages } from '../common/request-images.ts';
import { type RelayOneModelEntry } from './model-catalog.ts';
import type { RelayOneSettings } from './token-store.ts';
/** Anthropic Messages request, including signed thinking replay when this line produced it. */
export declare function buildRelayOneAnthropicRequest(options: GenerateOptions, images: ResolvedRequestImages, entry: RelayOneModelEntry, settings: RelayOneSettings): Record<string, unknown>;
interface OpenText {
    index: number;
    text: string;
}
interface PendingTool {
    index: number;
    id: string;
    name: string;
    arguments: string;
}
interface PendingThinking {
    index: number;
    kind: 'thinking' | 'redacted_thinking';
    text: string;
    signature: string;
    data: string;
}
export interface RelayOneAnthropicStreamState {
    blocks: OutboundContentBlock[];
    openText: Map<number, OpenText>;
    tools: Map<number, PendingTool>;
    thinking: Map<number, PendingThinking>;
    replayBlocks: (Record<string, unknown> | null)[];
    sawMessageStart: boolean;
    sawMessageStop: boolean;
    finishReason: string | null;
    stopExplanation: string | null;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    sawUsage: boolean;
    finished: boolean;
    hasToolCall: boolean;
}
export declare function createRelayOneAnthropicStreamState(): RelayOneAnthropicStreamState;
export declare function closeRelayOneAnthropicStream(state: RelayOneAnthropicStreamState): StreamChunk[];
export declare function assertRelayOneAnthropicStreamComplete(state: RelayOneAnthropicStreamState): void;
export declare function feedRelayOneAnthropicPayload(state: RelayOneAnthropicStreamState, event: unknown): StreamChunk[];
export declare function processRelayOneAnthropicLine(line: string, state: RelayOneAnthropicStreamState): StreamChunk[];
export {};
//# sourceMappingURL=mapper-anthropic.d.ts.map