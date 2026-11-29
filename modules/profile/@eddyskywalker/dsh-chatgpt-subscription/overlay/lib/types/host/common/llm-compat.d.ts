/**
 * Version bridge for the harness conversation model.
 *
 * Harness 0.1.7 flattened tool results: `tool-result` stopped being a content
 * block inside a user-role message and became a first-class `role: 'tool'`
 * message carrying `toolCallId`/`isError` directly, while
 * `GenerateOptions.messages` widened from `Message[]` to `RequestMessage[]` and
 * `MessageSourceMap` lost its catch-all `plugin` kind.
 *
 * Every mapper in this package reads the pre-0.1.7 vocabulary, so the request
 * path normalizes once at the adapter boundary ({@link normalizeGenerateOptions})
 * and the mappers keep one vocabulary on every supported harness generation.
 * The types below are that vocabulary: real harness block types for everything
 * the two generations share, plus this package's own `tool-result` block.
 *
 * @module dsh-chatgpt-subscription/llm-compat
 */
import { LlmError as HarnessLlmError, type ContentBlock as HarnessContentBlock, type GenerateOptions as HarnessGenerateOptions, type ToolSchema as HarnessToolSchema } from '@deepseek-ai/dsh-llm';
import type { ContextFormed } from '@deepseek-ai/dsh-llm/message';
export { type FinishReason, type StreamChunk, type TokenUsage, } from '@deepseek-ai/dsh-llm';
export type LlmErrorOptionsCompat = ConstructorParameters<typeof HarnessLlmError>[2];
export interface LlmErrorConstructorCompat {
    new (message: string, code: string, options?: LlmErrorOptionsCompat): HarnessLlmError;
    readonly prototype: HarnessLlmError;
}
export type LlmError = HarnessLlmError;
/**
 * `@deepseek-ai/dsh-llm@0.2.2-rc.3` 将 `new LlmError(msg, code, options)` 的第 2 参数收窄为
 * `BuiltinLlmFailureCode`，但运行时构造函数与 `LlmFailure.code` 仍接受任意非空字符串，
 * 且插件各线路长期使用 `PROVIDER_ERROR` / `UPSTREAM` 等自定义码。这里保持同一运行时引用，
 * 仅在编译期将 `code` 放宽为 `string` 以同时兼容全世代 harness。
 */
export declare const LlmError: LlmErrorConstructorCompat;
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** Content this package injects into a request no user turn produced. */
        'dsh-chatgpt-subscription': {
            kind: 'dsh-chatgpt-subscription';
        } & ContextFormed;
    }
}
/** This package's kind in the harness message-source map. */
export declare const PLUGIN_MESSAGE_SOURCE_KIND: "dsh-chatgpt-subscription";
/** The result of a tool invocation as every harness generation before 0.1.7 carried it. */
export interface ToolResultBlock {
    type: 'tool-result';
    toolCallId: string;
    content: ContentBlock[];
    isError?: boolean;
}
export interface ToolAdditionBlock {
    type: 'tool-addition';
    toolName: string;
}
export interface ToolRemovalBlock {
    type: 'tool-removal';
    toolName: string;
}
/**
 * Every content block the mappers read.
 *
 * Harness blocks the two generations share stay harness-typed — 0.1.7 dropped
 * the harness's own `tool-result` arm, and `Exclude` removes it where an older
 * harness still declares one — and {@link ToolResultBlock} supplies the single
 * spelling the mappers pattern-match on.
 */
export type ContentBlock = Exclude<HarnessContentBlock, {
    type: 'tool-result';
}> | ToolResultBlock | ToolAdditionBlock | ToolRemovalBlock;
/**
 * Blocks this package hands back to the harness.
 *
 * Emission sites build text, reasoning, tool-call, and image blocks only; the
 * harness has no `tool-result` block to accept one, so outbound values are the
 * shared harness blocks without it.
 */
export type OutboundContentBlock = Exclude<ContentBlock, ToolResultBlock | ToolAdditionBlock | ToolRemovalBlock>;
/** Producer-declared provenance, read for `kind` and the model replay envelope. */
export interface MessageSource {
    readonly kind: string;
    readonly callId?: unknown;
    readonly provider?: unknown;
    readonly replayState?: unknown;
}
/** One conversation message in the vocabulary the mappers read. */
export interface Message {
    readonly id?: unknown;
    readonly role: 'system' | 'developer' | 'user' | 'assistant';
    readonly content: ContentBlock[];
    readonly source?: MessageSource;
}
type HarnessToolHistory = HarnessGenerateOptions extends {
    toolHistory?: infer History;
} ? History : unknown;
/** Request options carrying the normalized conversation. */
export type GenerateOptions = Omit<HarnessGenerateOptions, 'messages' | 'tools' | 'purpose'> & {
    messages: Message[];
    tools?: Array<HarnessToolSchema & {
        deferLoading?: true;
    }>;
    toolHistory?: HarnessToolHistory;
    /** Forward auxiliary-request metadata without requiring each producer's declaration at this boundary. */
    purpose?: string;
};
/**
 * Normalize one harness message list into {@link Message}.
 *
 * A 0.1.7 `role: 'tool'` message is re-wrapped as the user-role message holding
 * one {@link ToolResultBlock} that the mappers expect, keeping the tool
 * provenance (`kind: 'tool'`) they use to tell a real tool result from a user
 * turn. A message that already carries that block keeps its own body instead of
 * nesting a second `tool-result` around it. Everything a newer harness adds
 * beside that keeps its own shape.
 * @param messages - Messages straight off the request options, in either generation's shape.
 * @returns The same conversation in the pre-0.1.7 vocabulary.
 */
export declare function normalizeMessages(messages: readonly unknown[] | undefined): Message[];
/**
 * Normalize request options for the mappers.
 * @param options - Request options the harness handed the adapter.
 * @returns The same options with {@link Message} history.
 */
export declare function normalizeGenerateOptions(options: HarnessGenerateOptions): GenerateOptions;
//# sourceMappingURL=llm-compat.d.ts.map