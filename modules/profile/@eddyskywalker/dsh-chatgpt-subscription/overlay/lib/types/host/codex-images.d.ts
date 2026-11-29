import type { AttachmentStore } from '@deepseek-ai/dsh-attachment';
import { OAuthService } from './oauth-service.ts';
type FetchLike = typeof fetch;
/**
 * Output canvases the Codex image endpoint accepts in `size`.
 *
 * These are the official client's own three canvases plus the default `auto`,
 * which lets the service pick. A size outside this set is not negotiated: the
 * backend answers it with a 400, so the tool refuses it before the request.
 */
export declare const CODEX_IMAGE_SIZES: readonly ["auto", "1024x1024", "1536x1024", "1024x1536"];
/** Render effort the endpoint accepts in `quality`; `auto` is the service's own default. */
export declare const CODEX_IMAGE_QUALITIES: readonly ["auto", "low", "medium", "high"];
/** Reference images one edit request may carry. */
export declare const MAX_CODEX_REFERENCE_IMAGES = 5;
export interface CodexImageToolOptions {
    fetchFn?: FetchLike;
}
export declare function createCodexImageTool(oauth: OAuthService, attachments: AttachmentStore, options?: CodexImageToolOptions): import("@deepseek-ai/dsh-tools").ToolDefinition;
export {};
//# sourceMappingURL=codex-images.d.ts.map