import type { Context } from '@deepseek-ai/cordis';
import { type RelayOneMediaStores } from './media-shared.ts';
export interface RelayOneVideoToolOptions {
    fetchFn?: typeof fetch;
    pollIntervalMs?: number;
    generationBudgetMs?: number;
    now?: () => number;
}
export declare function createRelayOneVideoTool(ctx: Context, stores: RelayOneMediaStores, options?: RelayOneVideoToolOptions): import("@deepseek-ai/dsh-tools").ToolDefinition;
//# sourceMappingURL=video-tool.d.ts.map