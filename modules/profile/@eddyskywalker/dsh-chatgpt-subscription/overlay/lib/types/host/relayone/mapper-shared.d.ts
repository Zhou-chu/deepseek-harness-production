import type { ContentBlock, GenerateOptions, Message } from '../common/llm-compat.ts';
import { type ResolvedRequestImages } from '../common/request-images.ts';
export declare function isRelayOneRecord(value: unknown): value is Record<string, unknown>;
export declare const relayOneString: (value: unknown) => string | undefined;
export declare const relayOneNumber: (value: unknown) => number | undefined;
export declare function relayOneArgsText(value: unknown): string;
export declare function relayOneSafeJson(value: string): unknown;
export declare function relayOneValidArguments(value: string): boolean;
export declare function relayOneTextOf(content: unknown): string;
export declare function relayOneToolResult(message: Message): ContentBlock & {
    type: 'tool-result';
} | undefined;
export declare function relayOneInstructionText(message: Message): string;
export declare function relayOneSystemText(options: GenerateOptions): string;
export declare function relayOneReplayOutputItems(message: Message): Record<string, unknown>[] | null;
export declare function relayOneReplayBlocks(message: Message): (Record<string, unknown> | null)[] | null;
export declare function relayOneImageParts(content: readonly ContentBlock[], images: ResolvedRequestImages, accepted: boolean): Array<{
    mediaType: string;
    data: string;
} | {
    unavailable: string;
}>;
export declare function relayOneEffort(options: GenerateOptions, configured: string | null, supported: readonly string[]): string | undefined;
//# sourceMappingURL=mapper-shared.d.ts.map