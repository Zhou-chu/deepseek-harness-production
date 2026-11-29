import { LlmError, type GenerateOptions, type OutboundContentBlock, type StreamChunk, type TokenUsage } from '../common/llm-compat.ts';
import { resolveRequestImages, type AttachmentImageReader, type ResolvedRequestImages } from '../common/request-images.ts';
import type { QianwenSettings } from './token-store.ts';
import type { QianwenCacheUsage } from './cache-stats.ts';
export { resolveRequestImages };
export type { AttachmentImageReader, ResolvedRequestImages };
export declare const QIANWEN_MAX_REQUEST_IMAGE_BYTES: number;
export declare function offloadOldestQianwenRequestImages(options: GenerateOptions, images?: ResolvedRequestImages): GenerateOptions;
export interface QianwenRequestBuild {
    body: Record<string, unknown>;
    cacheBreakpoints: number;
    summaryMode: boolean;
    encryptedReplays: number;
    missingEncryptedContent: number;
}
export declare function buildQianwenChatRequest(options: GenerateOptions, images?: ResolvedRequestImages, settings?: QianwenSettings): QianwenRequestBuild;
export interface QianwenParsedUsage {
    promptTokens: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    cacheWrite5mTokens: number;
    cacheWrite1hTokens: number;
    reasoningTokens: number;
}
export declare function parseQianwenUsage(raw: unknown): QianwenParsedUsage | undefined;
interface OpenText {
    index: number;
    type: 'text' | 'reasoning';
    text: string;
}
interface PendingTool {
    blockIndex: number;
    id: string;
    name: string;
    arguments: string;
    started: boolean;
}
export interface QianwenStreamState {
    sessionId?: string;
    model: string;
    summaryMode: boolean;
    blocks: OutboundContentBlock[];
    current: OpenText | null;
    toolCalls: Map<number, PendingTool>;
    encryptedByBlock: Map<number, string>;
    hasToolCall: boolean;
    finishReason: string | null;
    done: boolean;
    finished: boolean;
    sawUsage: boolean;
    usage: QianwenParsedUsage;
    encryptedReplays: number;
    missingEncryptedContent: number;
}
export declare function createQianwenStreamState(input: {
    sessionId?: string;
    model: string;
    summaryMode?: boolean;
    encryptedReplays?: number;
    missingEncryptedContent?: number;
}): QianwenStreamState;
export declare function feedQianwenChatChunk(state: QianwenStreamState, payload: unknown): StreamChunk[];
export declare function streamQianwenTokenUsage(state: QianwenStreamState): TokenUsage;
export declare function closeQianwenStream(state: QianwenStreamState): StreamChunk[];
export declare function processQianwenStreamLine(line: string, state: QianwenStreamState): StreamChunk[];
export declare function assertQianwenStreamComplete(state: QianwenStreamState): void;
export declare function readQianwenCacheUsage(state: QianwenStreamState): QianwenCacheUsage | undefined;
export declare function classifyQianwenFailure(status: number, detail: string): LlmError;
//# sourceMappingURL=mapper.d.ts.map