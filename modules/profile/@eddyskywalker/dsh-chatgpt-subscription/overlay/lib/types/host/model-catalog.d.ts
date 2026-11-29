import type { LlmModelInfo, LlmResolvedModelInfo } from '@deepseek-ai/dsh-llm';
import { type CodexWireCapabilities } from '../shared/model-catalog.ts';
import type { CodexCatalogEntry } from './codex-catalog.ts';
import type { SubscriptionPreferenceStore } from './preferences.ts';
export declare const PROVIDER_ID: "codex-chatgpt";
export declare const PROVIDER_NAME: "Codex\uFF08ChatGPT \u8BA2\u9605\uFF09";
export declare function listCodexModels(preferences?: SubscriptionPreferenceStore, live?: readonly CodexCatalogEntry[]): LlmModelInfo[];
export declare function resolveCodexModel(model: string, preferences?: SubscriptionPreferenceStore, live?: readonly CodexCatalogEntry[]): LlmResolvedModelInfo;
/**
 * Whether this line may state a tool change in the history instead of rewriting
 * the head.
 *
 * `in-history` rather than `addition-only`: this wire has an `additional_tools`
 * item to add a tool but nothing to withdraw one, so a removal has to keep its
 * declaration and travel as a note. Deleting the declaration would shorten the
 * head and throw the cached prefix away, which is the cost this mode exists to
 * avoid.
 *
 * `DSH_CODEX_TOOL_UPDATE=0` turns it off for one account without a code change,
 * the same escape hatch kimi-code carries for its own gate.
 *
 * @returns the mode to declare, or undefined when every request must restate the
 * complete tool list.
 */
export declare function codexToolUpdateMode(): 'in-history' | undefined;
/** Record a refusal, so every later request restates the complete tool list. */
export declare function disableCodexToolUpdate(): void;
/** Clear the latch. Only tests and a process restart call this. */
export declare function resetCodexToolUpdateLatch(): void;
/**
 * Resolve the wire capabilities of one model.
 *
 * The live listing outranks the shipped table, because the backend is the
 * authority on what this plan currently serves. A live entry that states no
 * Lite flag has said nothing about it, so the shipped table answers then - and
 * a model neither table knows is not Lite.
 *
 * @param model - the model id.
 * @param live - the live listing this call resolved against, when there is one.
 * @returns the capabilities for that model.
 */
export declare function resolveCodexWireCapabilities(model: string, live?: readonly CodexCatalogEntry[]): CodexWireCapabilities;
//# sourceMappingURL=model-catalog.d.ts.map