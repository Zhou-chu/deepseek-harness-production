import type { AttachmentStore } from '@deepseek-ai/dsh-attachment';
import { type RelayOneMediaStores } from './media-shared.ts';
export interface RelayOneImageToolOptions {
    fetchFn?: typeof fetch;
    pollIntervalMs?: number;
    generationBudgetMs?: number;
}
export declare function createRelayOneImageTool(attachments: AttachmentStore, stores: RelayOneMediaStores, options?: RelayOneImageToolOptions): import("@deepseek-ai/dsh-tools").ToolDefinition;
//# sourceMappingURL=image-tool.d.ts.map